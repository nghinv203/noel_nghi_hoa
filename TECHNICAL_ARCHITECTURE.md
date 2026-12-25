# Technical Architecture — A Christmas Garden for Hoa

## Stack
Vue 3 (Composition API) · TypeScript · Vite · Three.js (dùng trực tiếp, không TresJS) · GSAP · Web Audio API · Vitest · Vercel (static).

Không dùng Pinia hay router: trạng thái dùng chung chỉ là "đang ở beat nào, phase nào", được giữ trong `src/state/director.ts`.

## Luồng tổng quát
```
main.ts → App.vue
  ├─ LoadingScreen (font + dựng world theo bước, có % thật)
  ├─ StoryCanvas.vue ──(dynamic import)──> engine/experience.ts
  │      Engine (renderer, scene, camera, loop) + World (mọi object) + BeatRunner
  ├─ FallbackStory.vue (khi không có WebGL hoặc ?fallback=1)
  └─ Overlay Vue: GiftIntro / StoryText / LoveLetter / SecretLetter / FinalCard
          ↑ đọc director.state (beat, phase) — không bao giờ đọc object Three
```

## Director (state machine)
- `BEATS = gift → garden → hearts → confession → letter → crystal → finale`.
- `phase`: `cinematic` (không có UI) · `await` (chờ chạm vật thể) · `caption` (hiện chữ) · `ready` (chữ + nút Tiếp tục) · `reading` (đang đọc thư) · `end` (màn kết).
- `advance()` chỉ chạy khi phase là `ready`/`reading` (chống bấm đúp); `advance(true)` dành cho engine tự chuyển cảnh.
- `interact()` = chạm vật thể 3D hoặc nút HTML tương ứng (cùng một đường xử lý).
- `replay()` → về `garden`; `restart()` → về `gift`. Cả hai tăng `runId` để engine dừng timeline cũ.

## Engine
- Một `WebGLRenderer` duy nhất trong suốt vòng đời trang. Không mount/unmount WebGL giữa các cảnh.
- sRGB, PMREM `RoomEnvironment` làm `scene.environment`. Chỉnh màu nằm trong `grading.ts`: tone mapping Neutral + tương phản dịu + tối ngả tím, sáng ngả ấm. Chạy ngay trong shader vật liệu nên có ở mọi tier và không thêm lượt vẽ.
- Vòng lặp `setAnimationLoop`; dừng khi `document.hidden`; mất WebGL context thì dừng và chờ 4 giây: trình duyệt trả lại thì dựng lại env map rồi chạy tiếp, không trả thì chuyển sang bản 2D.
- Không có reactivity của Vue trong vòng lặp. Object Three nằm trong biến module/class.
- Composer và bloom được tải bằng dynamic import, chỉ khi tier là HIGH.
- `dispose()` giải phóng geometry, material, texture, render target và listener.

### Quality tiers (`engine/quality.ts`)
| | HIGH | MEDIUM | LOW |
|---|---|---|---|
| DPR (tối thiểu–tối đa) | 1.5–2 | 1–2.5 | 1–1.5 |
| Trần điểm ảnh mỗi frame | 5 triệu | 2,1 triệu | 0,9 triệu |
| Khử răng cưa | MSAA 4x trong vùng đệm composer | MSAA canvas | MSAA canvas |
| Tuyết | 6000 | 3000 | 1200 |
| Shadow | PCF 2048 | PCF 2048 | không (blob shadow) |
| Bloom | có | không | không |
| Pháo hoa (hạt/burst) | 140 | 100 | 60 |
| Hoa instanced | 700 | 450 | 250 |

Chọn tier theo chuỗi GPU, `deviceMemory`, `hardwareConcurrency`, màn hình/touch; GPU tích hợp của laptop (Intel/Iris/UHD, Radeon Graphics) xếp MEDIUM. Ghi đè bằng `?tier=`. Khi chạy, nếu frame time trung bình > 22 ms trong 3 giây thì hạ dần: tắt bloom → giảm DPR → bóng cập nhật 1/4 số frame (bình thường HIGH vẽ bóng mỗi frame, tier khác cách một frame). Không bậc nào làm shader biên dịch lại (composer vẫn giữ khi tắt bloom). Hai bậc liền không nhanh lên được (vd. máy tự giới hạn 30 fps) thì dừng.

Bloom (chỉ HIGH) dùng ngưỡng 1.5: chỉ vật phát sáng (đèn, đèn lồng, ngôi sao) mới loé; ngưỡng thấp hơn làm cả mặt tuyết loang sương sữa.

**Trái tim pha lê không dùng transmission thật ở tier nào.** Đã thử: `MeshPhysicalMaterial.transmission` cho mảng đen ở các vùng mẫu khúc xạ rơi ra ngoài màn hình (khác nhau theo GPU) và lộ cây thông sẫm phía sau như ô kính. Thay bằng vỏ trong mờ + iridescence + clearcoat, mặt trong cộng sáng nhẹ, lõi opaque đập theo nhịp; quầng sáng `renderOrder = -1` để không phủ trắng nửa tim khi xoay. Rừng thông phía sau tim được dọn (nón trống trong `isClear`) để nền là tuyết và trời.

### Camera (`engine/CameraRig.ts`)
Mỗi shot = `{ target, dir, radius }`. Khoảng cách được tính sao cho một khối cầu bán kính `radius` nằm gọn trong khung, theo cả FOV ngang và FOV dọc (dùng FOV gốc, nên zoom FOV không bị khoảng cách bù trừ). Màn dọc cho tràn ngang ×1.35 để camera không phải lùi quá xa và chỉ dùng ~78% chiều cao (tablet dọc gần vuông cũng có chữ trên/dưới); màn ngang chỉ cho chủ thể dùng ~64% chiều cao vì khu chữ chiếm phần đáy. Khi khu chữ hiện (phase ≠ cinematic), `setViewOffset` dời khung theo `rig.frameTarget` (ngang, dọc); giá trị cho từng cảnh nằm ở `experience.ts`.

`rig.format` có ba kiểu bố cục: `portrait`, `wide`, `compact`. `compact` là điện thoại xoay ngang (cao ≤ 540px): chủ thể sang nửa trái, chữ sang nửa phải. Ngưỡng này phải khớp media query `(orientation: landscape) and (max-height: 540px)` trong CSS.

Một camera chỉ có một chuyển động: `moveTo` mới (hoặc `cut`) huỷ chuyển động đang chạy. Điểm xuất phát được chốt ở `onStart` **hoặc** ở lần `onUpdate` đầu tiên — GSAP có lúc bỏ qua `onStart` khi lần render đầu của tween bị chặn sự kiện (timeline mới tạo ngay trong callback của timeline cũ bị kill), và trước đây khi đó camera bay từ gốc toạ độ (trong lòng cây thông).

Chuyển động bị thay thế để lại **đà** (`v0·t·e^(−t/τ)`), nên bấm Tiếp tục khi camera đang bay không làm nó khựng. Zoom là hệ số trên FOV gốc, giữ qua resize và được beat runner thả về 1 từ từ. Độ dời khung là lò xo tắt dần tới hạn, khởi động từ vận tốc 0.

## Chống khựng
- **Số đèn không đổi giữa các beat.** Three.js biên dịch lại mọi vật liệu khi số đèn đang hiện thay đổi. `world.pose()` giữ tổng cố định: hộp quà bù bằng đèn tắt, cảnh pha lê mượn suất của các đèn lồng ở xa. Thêm/bớt đèn thì phải giữ quy tắc này (kiểm bằng `renderer.info.programs.length` qua cả luồng: không được tăng).
- **Làm ấm GPU lúc loading:** `Engine.compile()` biên dịch một lần, `Engine.prime()` vẽ thử ba beat để geometry, texture, shadow map lên GPU trước.
- **Khu chữ đầu tiên:** `App.vue` vẽ sẵn một khu chữ sau màn loading (`inert`, `aria-hidden`). Lần đầu trình duyệt dựng dải nền và chữ tốn hơn 100 ms, trước đây rơi đúng vào cảnh khu vườn.
- **Hoà cảnh:** đổi beat thì khung hình cuối được chép lên canvas `.dissolve` rồi tan dần trên cảnh mới; mọi thay đổi tức thời của `pose()` nằm bên dưới. Màn che đang kín (gift → garden) thì bỏ qua.
- **Thời gian:** shader dùng tổng `dt` đã kẹp (50 ms), GSAP `lagSmoothing(50, 50)` cùng ngưỡng → máy khựng thì cảnh chậm lại chứ không nhảy cóc.
- **CSS:** không animate `filter: blur` hay `box-shadow`; chỉ `opacity`/`transform`.

Quầng sáng cộng sáng (`glowSprite(…, behind)`) được đẩy lùi ra sau vật thể theo hướng nhìn mỗi frame, nên ngôi sao/trái tim xoay không bị nửa gần camera cộng trắng thành "khuyết". Camera di chuyển theo đường cong Bezier bậc hai (có độ vồng `arc`) bằng GSAP. Khi resize, vị trí của shot hiện tại được tính lại.

### World
- `environment.ts`: sky dome shader (chạng vạng, mây, `uNight` bật sao, trăng và cực quang; có dither chống phân bậc màu), fog, đèn, `focusShadow()` ôm khung bóng sát từng cảnh.
- `terrain.ts`: mặt đất là một lưới duy nhất, đồi nằm trong lưới. Mọi vật đặt theo `groundHeight()`, cùng hàm dựng lưới, nên không vật nào lơ lửng. Phẳng ở mọi chỗ nhân vật đi (có test). Bóng tiếp xúc cũng ở đây.
- `snow.ts`: một `THREE.Points` + shader; vị trí tính trên GPU theo thời gian, quấn quanh camera bằng `mod` nên CPU không phải cập nhật mỗi frame.
- `garden.ts`: ghép các phần `foliage.ts` (hình tầng lá + shader lá và tuyết), `forest.ts` (rừng instanced), `village.ts` (nhà, khói, ghế, đèn lồng), `flora.ts` (hoa mỗi luống một InstancedMesh; cây anh đào rủ: một vòm liền phủ hoa năm cánh instanced, dây hoa đung đưa, sáng tối tính theo cả vòm), `glows.ts` (mọi quầng sáng trong một lần vẽ); cùng sao trôi, đom đóm, tia sáng.
- `tree.ts`: cây thông lớn, đèn dây bằng shader instanced (`uLit` để bật đèn tuần tự), quả châu, ngôi sao.
- `characters.ts`: gấu và thỏ dựng procedural (rig bằng pivot), animator procedural (thở, chớp mắt, đi, vẫy tay, nhảy, nhìn, đưa tim).
- `giftBox.ts`: hộp quà mở đầu có nắp (nơ lỏng → rung → bật nắp); hộp pha lê có 4 vách mở ra như cánh hoa.
- `envelope.ts`: phong thư nhiều lớp (lưng + lót, lá thư, túi trước, nắp, sáp). Nếp gấp, bóng và viền vàng vẽ vào texture; mỗi lớp một độ sâu riêng (hằng số `Z`), vì hai mặt trùng độ sâu sẽ nháy. Khi mở, nắp lật ra sau lưng thư rồi lá thư mới trượt lên.
- `props.ts` (trái tim pha lê), `effects.ts` (burst/pháo hoa dùng chung shader, sóng sáng, hạt hình tim, glow sprite).

### Độ mềm hình ảnh (vòng 3)
- Hình khối mượt: thông nhỏ 28 cạnh, đá lát là cuội dẹt (sphere ép), cột đèn 12 cạnh màu taupe ấm thay vì sắt đậm.
- Cây lớn: mỗi tầng 144×6 đỉnh, pháp tuyến hình nón trơn; lá và tuyết tính theo từng điểm ảnh trong shader (tô bằng màu đỉnh thì mảng tuyết vỡ theo cạnh tam giác).
- Ánh sáng: hemisphere 0.95, mặt trời 1.6, bóng `intensity 0.7`, `radius 6`; sương vườn 26→145.
- Ngôi sao, sao nhỏ và trái tim pha lê đung đưa thay vì quay tròn, nên không bao giờ nằm ngang thành một thanh.
- Quầng sáng (`glowSprite`) hoà kiểu screen: không vượt ngưỡng nên không cháy thành đĩa trắng. `auraSprite` nhuộm màu, dùng khi nền phía sau đã gần trắng.
- Bụng gấu/thỏ là màu tô trên thân, không phải khối cầu lồng vào (hai mặt gần trùng nhau cắt thành mép xé).
- Ruy băng: satin (metalness 0.15, sheen 1). Kim loại phản chiếu trời chạng vạng thành nâu ô liu.
- Vignette CSS pastel trên canvas (tím nhạt ban ngày, mận đậm ban đêm), không tốn GPU.

### Nâng cấp hình ảnh và hiệu năng (vòng 8)
- **Gộp vẽ:** `mergeParts()` nướng màu và vị trí vào đỉnh, nên một ngôi nhà hay một nhân vật chỉ còn vài lần vẽ. Số hình học giảm từ 215 xuống 139.
- **Tuyết trên cây** là lớp bột tan dần vào lá, có bóng xanh ở mép. Đừng cho nó viền sắc: mảng trắng viền sắc trùng màu nền trông như lỗ thủng trên cây.
- **Không dùng `fract(sin(x) * 43758)` với giá trị nội suy** (varying) trong shader. Sai số cỡ 1 ulp của GPU điện thoại bị nhân lên thành nhiễu đổi theo từng khung: lớp tuyết trên cây từng nhấp nháy vì vậy, trong khi GPU máy tính không lộ lỗi. Chỉ băm trên số nguyên (`floor`), hoặc dùng sóng sin thoải.
- **Trái tim pha lê** khúc xạ bằng cách tự đọc env map trong shader, nên không gặp mảng đen của `transmission`. r187 dùng cube PMREM (`ENVMAP_TYPE_PMREM`), không còn `textureCubeUV`.
- **Tương tác:** rê chuột vào hộp quà, phong thư, trái tim thì chúng nhấc nhẹ; chạm Gấu hoặc Thỏ thì hai bạn phản ứng; chạm chỗ khác thì có bụi sáng.
- **Không dùng** AO, DoF, motion blur, film grain dạng hậu kỳ: GPU tích hợp không gánh nổi. Thay bằng bóng tiếp xúc, bóng giữa các tầng lá, dither và vignette CSS.

### Beats (`engine/beats.ts`)
Mỗi beat: `enter(ctx)` gọi `world.pose(beat)` để đưa world về trạng thái chuẩn của beat (giúp replay/nhảy cảnh luôn đúng), rồi dựng timeline GSAP. Timeline của beat trước bị kill khi đổi beat. `interact(ctx)` xử lý cú chạm.

## Audio (`src/audio/`)
- AudioContext và đường tiếng được dựng lúc loading (`audio.prepare()`, tạm dừng, im lặng) vì tốn 100–150 ms; chỉ phát từ lần chạm đầu tiên (`audio.init()`).
- Nhạc: bản violin tự sáng tác (`violinScore.ts`, 16 ô nhịp, 58 BPM, giai điệu hạ một quãng tám cho ấm, 3 lớp: cello trầm, dàn dây ngân, violin solo). Mỗi nốt là một oscillator răng cưa và một tam giác lệch nhẹ → lowpass → peaking ~1,2 kHz → envelope kéo cung, vibrato vào dần; không cần file mẫu. Reverb là ConvolverNode với impulse tự sinh. Nhạc **luôn bật** (không có nút tắt): fade in từ cú chạm đầu tiên, tạm dừng khi ẩn tab, tự phát lại khi quay về hoặc chạm lại.
- Nếu có `public/audio/violin.mp3` thì phát file đó lặp lại thay cho bộ lập lịch.
- Âm lượng và số lớp nhạc đổi theo beat (`audio.config.ts`). Mọi SFX đều tổng hợp bằng Web Audio.

## Fallback
`FallbackStory.vue` dùng cùng director, cùng nội dung config và cùng các component overlay, chỉ thay nền bằng minh họa SVG/CSS. Mọi tương tác đều có nút HTML tương đương.

## Tham số URL (QA)
`?debug=1` (FPS + renderer.info; đồng thời gắn `window.__noel = { engine, world, director, gsap }` để soi từ console) · `?tier=high|medium|low` · `?beat=<id>` · `?fallback=1`.

## Chạy, kiểm thử, deploy
```sh
npm install
npm run dev        # http://localhost:5179 và http://<IP-LAN>:5179 (server.host = true)
npm test           # vitest: director, story config, quality tier, địa hình, bố cục camera
npm run typecheck
npm run build      # vue-tsc -b && vite build → dist/
npm run preview    # http://localhost:4179 và http://<IP-LAN>:4179
```
Mở trên điện thoại: điện thoại và máy tính cùng Wi-Fi, mở `http://<IP-Wi-Fi-của-máy>:5179`. Nếu không vào được, cho phép Node.js qua Windows Firewall ở mạng Private. Trang chạy qua http thường vẫn có WebGL và Web Audio; `navigator.deviceMemory` chỉ có trong secure context nên qua IP tier được chọn mà không có thông tin bộ nhớ (vẫn đúng).

Vercel: `vercel.json` đã khai báo framework vite, `npm run build`, output `dist`, cache immutable cho `/assets/*`, 7 ngày cho `/audio/*`. Deploy: `npx vercel` (preview) rồi `npx vercel --prod`, hoặc import repo trên vercel.com. Trang có `noindex`.
