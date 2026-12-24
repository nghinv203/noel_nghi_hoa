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
- `NeutralToneMapping`, sRGB, PMREM `RoomEnvironment` làm `scene.environment`.
- Vòng lặp `setAnimationLoop`; dừng khi `document.hidden`; `webglcontextlost` → chuyển sang fallback.
- Không có reactivity của Vue trong vòng lặp. Object Three nằm trong biến module/class.
- `dispose()` giải phóng geometry, material, texture, render target và listener.

### Quality tiers (`engine/quality.ts`)
| | HIGH | MEDIUM | LOW |
|---|---|---|---|
| DPR tối đa | 2 | 1.5 | 1 |
| Tuyết | 6000 | 3000 | 1200 |
| Shadow | PCF 2048 | PCF 1024 | không (blob shadow) |
| Bloom | có | không | không |
| Pháo hoa (hạt/burst) | 140 | 100 | 60 |
| Hoa instanced | 700 | 450 | 250 |

Chọn tier theo chuỗi GPU, `deviceMemory`, `hardwareConcurrency`, màn hình/touch; GPU tích hợp của laptop (Intel/Iris/UHD, Radeon Graphics) xếp MEDIUM. Ghi đè bằng `?tier=`. Khi chạy, nếu frame time trung bình > 22 ms trong 3 giây thì hạ dần: bloom → DPR → shadow (bloom tốn nhất mà ít ảnh hưởng độ nét nhất).

Bloom (chỉ HIGH) dùng ngưỡng 1.5: chỉ vật phát sáng (đèn, đèn lồng, ngôi sao) mới loé; ngưỡng thấp hơn làm cả mặt tuyết loang sương sữa.

**Trái tim pha lê không dùng transmission thật ở tier nào.** Đã thử: `MeshPhysicalMaterial.transmission` cho mảng đen ở các vùng mẫu khúc xạ rơi ra ngoài màn hình (khác nhau theo GPU) và lộ cây thông sẫm phía sau như ô kính. Thay bằng vỏ trong mờ + iridescence + clearcoat, mặt trong cộng sáng nhẹ, lõi opaque đập theo nhịp; quầng sáng `renderOrder = -1` để không phủ trắng nửa tim khi xoay. Rừng thông phía sau tim được dọn (nón trống trong `isClear`) để nền là tuyết và trời.

### Camera (`engine/CameraRig.ts`)
Mỗi shot = `{ target, dir, radius }`. Khoảng cách được tính sao cho một khối cầu bán kính `radius` nằm gọn trong khung, theo cả FOV ngang và FOV dọc (dùng FOV gốc, nên zoom FOV không bị khoảng cách bù trừ). Màn dọc cho tràn ngang ×1.35 để camera không phải lùi quá xa và chỉ dùng ~78% chiều cao (tablet dọc gần vuông cũng có chữ trên/dưới); màn ngang chỉ cho chủ thể dùng ~64% chiều cao vì khu chữ chiếm phần đáy. Khi khu chữ hiện (phase ≠ cinematic), `setViewOffset` đẩy chủ thể lên (dọc 17%, ngang 16%; màn kết đẩy xuống 12% vì chữ nằm trên; trang đầu đẩy xuống 6–8% vì chữ ở cả trên lẫn dưới).

Một camera chỉ có một chuyển động: `moveTo` mới (hoặc `cut`) huỷ chuyển động đang chạy. Điểm xuất phát được chốt ở `onStart` **hoặc** ở lần `onUpdate` đầu tiên — GSAP có lúc bỏ qua `onStart` khi lần render đầu của tween bị chặn sự kiện (timeline mới tạo ngay trong callback của timeline cũ bị kill), và trước đây khi đó camera bay từ gốc toạ độ (trong lòng cây thông).

Quầng sáng cộng sáng (`glowSprite(…, behind)`) được đẩy lùi ra sau vật thể theo hướng nhìn mỗi frame, nên ngôi sao/trái tim xoay không bị nửa gần camera cộng trắng thành "khuyết". Camera di chuyển theo đường cong Bezier bậc hai (có độ vồng `arc`) bằng GSAP. Khi resize, vị trí của shot hiện tại được tính lại.

### World
- `environment.ts`: sky dome shader (gradient chạng vạng, `uNight` cho finale), fog, hemisphere, directional (shadow), ambient.
- `snow.ts`: một `THREE.Points` + shader; vị trí tính trên GPU theo thời gian, quấn quanh camera bằng `mod` nên CPU không phải cập nhật mỗi frame.
- `garden.ts`: mặt đất, đồi, rừng thông instanced, đá lát lối đi, nhà gỗ, đèn lồng, hoa instanced (lắc trong shader), sao trôi, đom đóm phép thuật, tia sáng.
- `tree.ts`: cây thông lớn, đèn dây bằng shader instanced (`uLit` để bật đèn tuần tự), quả châu, ngôi sao.
- `characters.ts`: gấu và thỏ dựng procedural (rig bằng pivot), animator procedural (thở, chớp mắt, đi, vẫy tay, nhảy, nhìn, đưa tim).
- `giftBox.ts`: hộp quà mở đầu có nắp (nơ lỏng → rung → bật nắp); hộp pha lê có 4 vách mở ra như cánh hoa.
- `envelope.ts`, `crystalHeart.ts`, `effects.ts` (burst/pháo hoa dùng chung shader, sóng sáng, hạt hình tim, glow sprite).

### Độ mềm hình ảnh (vòng 3)
- Hình khối mượt: thông nhỏ 28 cạnh, đá lát là cuội dẹt (sphere ép), cột đèn 12 cạnh màu taupe ấm thay vì sắt đậm.
- Cây lớn: mỗi tầng 64×18 đỉnh, pháp tuyến hình nón trơn; tuyết chỉ ở dải đầu cành. (Với 6 hàng đỉnh, màu tuyết bị nội suy kéo dài thành vệt trắng dọc thân.) Mép tầng lượn tròn, không răng cưa.
- Ánh sáng: hemisphere 0.95, mặt trời 1.6, bóng `intensity 0.7`, `radius 6`; sương vườn 26→145.
- Ngôi sao đung đưa ±0.5 rad thay vì quay tròn, nên không bao giờ nằm ngang thành một thanh.
- Ruy băng: satin (metalness 0.15, sheen 1). Kim loại phản chiếu trời chạng vạng thành nâu ô liu.
- Vignette CSS pastel trên canvas (tím nhạt ban ngày, mận đậm ban đêm), không tốn GPU.

### Beats (`engine/beats.ts`)
Mỗi beat: `enter(ctx)` gọi `world.pose(beat)` để đưa world về trạng thái chuẩn của beat (giúp replay/nhảy cảnh luôn đúng), rồi dựng timeline GSAP. Timeline của beat trước bị kill khi đổi beat. `interact(ctx)` xử lý cú chạm.

## Audio (`src/audio/`)
- AudioContext chỉ được tạo trong lần chạm đầu tiên.
- Nhạc: bản violin tự sáng tác (`violinScore.ts`, 16 ô nhịp, 58 BPM, giai điệu hạ một quãng tám cho ấm, 3 lớp: cello trầm, dàn dây ngân, violin solo). Mỗi nốt là hai oscillator răng cưa lệch nhẹ → lowpass → peaking ~1,2 kHz → envelope kéo cung, vibrato vào dần; không cần file mẫu. Reverb là ConvolverNode với impulse tự sinh. Nhạc **luôn bật** (không có nút tắt): fade in từ cú chạm đầu tiên, tạm dừng khi ẩn tab, tự phát lại khi quay về hoặc chạm lại.
- Nếu có `public/audio/violin.mp3` thì phát file đó lặp lại thay cho bộ lập lịch.
- Âm lượng và số lớp nhạc đổi theo beat (`audio.config.ts`). Mọi SFX đều tổng hợp bằng Web Audio.

## Fallback
`FallbackStory.vue` dùng cùng director, cùng nội dung config và cùng các component overlay, chỉ thay nền bằng minh họa SVG/CSS. Mọi tương tác đều có nút HTML tương đương.

## Tham số URL (QA)
`?debug=1` (FPS + renderer.info; đồng thời gắn `window.__noel = { engine, world }` để soi từ console) · `?tier=high|medium|low` · `?beat=<id>` · `?fallback=1`.

## Chạy, kiểm thử, deploy
```sh
npm install
npm run dev        # http://localhost:5179 và http://<IP-LAN>:5179 (server.host = true)
npm test           # vitest: director, story config, quality tier
npm run typecheck
npm run build      # vue-tsc -b && vite build → dist/
npm run preview    # http://localhost:4179 và http://<IP-LAN>:4179
```
Mở trên điện thoại: điện thoại và máy tính cùng Wi-Fi, mở `http://<IP-Wi-Fi-của-máy>:5179`. Nếu không vào được, cho phép Node.js qua Windows Firewall ở mạng Private. Trang chạy qua http thường vẫn có WebGL và Web Audio; `navigator.deviceMemory` chỉ có trong secure context nên qua IP tier được chọn mà không có thông tin bộ nhớ (vẫn đúng).

Vercel: `vercel.json` đã khai báo framework vite, `npm run build`, output `dist`, cache immutable cho `/assets/*`, 7 ngày cho `/audio/*`. Deploy: `npx vercel` (preview) rồi `npx vercel --prod`, hoặc import repo trên vercel.com. Trang có `noindex`.
