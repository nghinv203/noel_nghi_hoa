# Kế hoạch — "A Christmas Garden for Hoa" (Vue 3 + Three.js)

## Context
- Folder `D:\2_Learnspace\Free\10_Noel` **đang rỗng**, chưa có git → dự án tạo mới hoàn toàn, không có code cũ để giữ.
- Mục tiêu: một website 3D WebGL thật (không phải landing page giả 3D), mobile-first, có 7 cảnh điện ảnh: Nghị kể cho Hoa nghe một câu chuyện tỏ tình dịp Giáng Sinh, kết thúc bằng trái tim pha lê và lá thư bí mật.
- Toolchain đã kiểm tra: Node 24.18, npm 11.16, pnpm 12.3, Vercel CLI 43.3.
- Ràng buộc người dùng: **mọi tài liệu kế hoạch đặt ngay trong folder hiện tại** (không dùng nơi khác); **cấm tạo artifact** (không publish lên claude.ai, không Claude Docs, không Figma).
- Áp dụng skill ui-taste (new-work + overdrive + anti-slop-craft + craft + visual-verification). Hạn chế phải nói rõ: phiên này **không có công cụ tạo ảnh được phép dùng** (Figma generate_image bị loại vì cấm artifact/dịch vụ ngoài) và **không có Uizze MCP** → không có ảnh target. Thiết kế dựa trên "direction contract" bên dưới, kiểm chứng bằng ảnh chụp render thật; **không tuyên bố khớp 1:1**.

## Bước 0 (ngay sau khi duyệt)
Ghi 3 file vào chính folder dự án, nội dung lấy từ kế hoạch này:
- `IMPLEMENTATION_PLAN.md` — các phase, beat, tiêu chí hoàn thành, verification.
- `TECHNICAL_ARCHITECTURE.md` — engine, director, camera, quality tier, audio, fallback.
- `ASSET_PLAN.md` — mọi asset là procedural/tự tạo + nguồn và license của font/mẫu piano.
Sau đó `git init` (không commit nếu người dùng chưa yêu cầu).

## Direction contract (ui-taste)
- **Thesis:** "Quả cầu tuyết thu nhỏ mà Nghị tự tay làm cho một người duy nhất". Tránh mặc định của thể loại (nền đêm navy + kim tuyến vàng + chữ script "Merry Christmas") và cả cái đối lập dễ đoán (tối giản trắng). Thế giới là một khu vườn miniature lúc hoàng hôn pastel, có chiều sâu, ấm.
- **Authority:** Create (không có hệ thống cũ).
- **Mục đích bề mặt:** Experience — thế giới 3D dẫn dắt; chữ ít, đặt trực tiếp trên cảnh với scrim mềm, không dùng thẻ kính mờ.
- **Palette (vai trò):** nền trời gradient lavender `#C9B8E8` → baby-blue `#BFD9F2` lúc chạng vạng (không đen); tuyết `#FBF8F4`; giấy thư cream `#F6EBDD`; chữ plum-ink `#3B2A3A` (một họ neutral **ấm** duy nhất); **accent duy nhất = rose `#C2526B`** (nút chính, trạng thái active, tiến trình; kiểm contrast chữ trắng ≥4.5:1); pastel pink `#F7C9D4`, champagne `#E9D3A6` dùng cho vật liệu 3D/viền; hỗ trợ pine `#2F5D50`, amber `#F4B860` (đèn).
- **Typography (có subset tiếng Việt, tự host qua @fontsource):** lời kể/thư = Cormorant Garamond (nhấn mạnh bằng italic cùng họ); UI/nút/input = Be Vietnam Pro; chữ ký tay = Dancing Script **chỉ** dùng cho "With love, from Nghị." và chữ ký thư. Kiểm glyph dấu tiếng Việt khi build; nếu Cormorant lỗi dấu thì thay bằng Lora.
- **Shape lock:** nút & input = pill; giấy thư = radius 4px; không có loại radius thứ ba.
- **Signature interaction:** "vật thể chính là nút bấm" — chạm vào hộp quà / phong thư / trái tim 3D (raycast), luôn có nút HTML tương đương để truy cập bằng bàn phím/screen reader.
- **Motion grammar:** camera luôn đi bằng đường cong mượt (GSAP `power2.inOut`/`sine.inOut`, 2.5–6s); UI vào bằng fade + translateY 8px, ease-out `cubic-bezier(.23,1,.32,1)` <300ms; reduced-motion → camera cắt bằng cross-fade, bỏ pháo hoa nháy.
- **Pre-flight chống slop:** 1 accent hue, 0 emoji trong chrome (trừ "❤️" trong câu kết do brief yêu cầu), 0 gradient không có lý do (gradient trời là có lý do), một nhãn cho một ý định ("Tiếp tục" dùng thống nhất).

## Quyết định kỹ thuật chính
1. **Three.js thuần, không TresJS.** Cảnh là một thế giới liên tục được điều khiển bằng timeline GSAP mệnh lệnh; một renderer, một scene, một vòng lặp. TresJS chỉ thêm lớp reactive vào vòng lặp mà không có lợi ích ở đây (brief cho phép: "where it improves").
2. **Không Pinia, không router.** Một `director` (state machine nhỏ, `reactive` chỉ chứa beat hiện tại + cờ UI) là đủ. Đối tượng Three giữ ngoài reactivity (`markRaw`/biến module).
3. **7 cảnh = 7 "beat" trong cùng một thế giới**, không mount/unmount WebGL. Mỗi beat là module TS có `enter(ctx)`, `exit()`, `reset()`; overlay chữ là component Vue.
4. **Âm nhạc:** bản piano **tự sáng tác** (lưu dạng nốt trong `pianoScore.ts`), phát bằng Web Audio với mẫu Salamander Grand Piano (CC-BY 3.0, ~12 mẫu mp3 tải về `public/audio/salamander/`, ghi công trong ASSET_PLAN + footer credits nhỏ), pitch-shift giữa các mẫu, reverb bằng ConvolverNode với impulse sinh ra. Mẫu lỗi → synth additive dự phòng. Nếu có `public/audio/piano.mp3` (người dùng tự thêm) thì `audio.config.ts` ưu tiên file đó. SFX (mở quà, lấp lánh, chuông, trái tim) đều tổng hợp bằng Web Audio → 0 asset. Không có dependency audio.
5. **Mọi asset 3D procedural** (geometry Three + vật liệu PBR) — không cần model ngoài.

## Cấu trúc dự án (tại `D:\2_Learnspace\Free\10_Noel`)
```
index.html  package.json  vite.config.ts  tsconfig*.json  vercel.json
IMPLEMENTATION_PLAN.md  TECHNICAL_ARCHITECTURE.md  ASSET_PLAN.md
public/audio/salamander/*.mp3
qa/                         # ảnh chụp + visual-evidence.json (ngoài public)
src/
  main.ts  App.vue
  config/story.config.ts    # TẤT CẢ chữ: tên, lời kể từng beat, thư chính, thư bí mật, câu kết
  config/audio.config.ts
  state/director.ts         # beat: loading→gift→garden→hearts→confession→letter→crystal→finale
  engine/
    Engine.ts               # renderer, scene, clock, resize, visibility pause, composer, dispose
    quality.ts              # tier HIGH/MED/LOW + hạ cấp khi FPS thấp
    CameraRig.ts            # shot {target, hướng, bán kính chủ thể} → tự tính khoảng cách theo aspect
    materials.ts  environment.ts (trời shader, fog, đèn, PMREM)
    picking.ts              # raycast chạm
    world/ snow.ts garden.ts tree.ts giftBox.ts characters.ts envelope.ts
           crystalHeart.ts sparkles.ts heartParticles.ts fireworks.ts
    beats/ gift.ts garden.ts hearts.ts confession.ts letter.ts crystal.ts finale.ts
  audio/useAudio.ts  pianoScore.ts  sfx.ts
  components/ui/        LoadingScreen MusicToggle StoryProgress PrimaryButton
  components/narrative/ GiftIntro StoryText LoveLetter SecretLetter FinalCard
  components/FallbackStory.vue   # bản 2D khi không có WebGL
  styles/tokens.css global.css
tests/ director.spec.ts story.spec.ts quality.spec.ts
```
(Lệch khỏi cấu trúc gợi ý: `scenes/*.vue` → `engine/beats/*.ts` vì 3D là mệnh lệnh; brief cho phép.)

## Engine & thế giới
- **Renderer:** `WebGLRenderer` (antialias theo tier), ACES tone mapping, sRGB, `setAnimationLoop`; dừng khi `document.hidden`; xử lý `webglcontextlost/restored`.
- **Quality tier** (`quality.ts`): dựa trên `deviceMemory`, `hardwareConcurrency`, chuỗi GPU (`WEBGL_debug_renderer_info`), kích thước màn hình. HIGH: DPR≤2, tuyết 6000, shadow PCFSoft 2048, bloom; MED: DPR≤1.5, tuyết 3000, shadow 1024, không bloom (emissive + sprite glow); LOW: DPR 1, tuyết 1200, không shadow (blob shadow dưới nhân vật), trái tim không transmission. Đo frame time trung bình 2s; >22ms liên tục → hạ DPR rồi hạ tier.
- **Tuyết:** một `THREE.Points` với `ShaderMaterial`; vị trí tính trên GPU từ `time` (rơi + gió + drift sin, `mod` để tái chế) → 0 cập nhật CPU mỗi frame; kích thước/tốc độ ngẫu nhiên, fade theo độ sâu; một lớp nhỏ bông tuyết gần camera.
- **Ánh sáng:** Hemisphere (trời lavender/đất tuyết) + Directional ấm có shadow + Point light amber ở đèn lồng/cây + Spotlight cho cảnh tỏ tình; emissive cho đèn dây (shader nhấp nháy theo instance phase).
- **Khu vườn (garden.ts):** mặt đất tuyết (plane có displacement nhẹ), đồi nền (low-poly mờ trong fog), lối đi, 3–4 nhà gỗ nhỏ, hàng rào, đèn lồng, hoa pastel & cây thông nhỏ **InstancedMesh**, sao trôi; 3 lớp tiền/trung/hậu cảnh; fog màu lavender. Cây thông lớn ở tâm (cone xếp tầng + đèn dây instanced + ngôi sao).
- **Vùng trong thế giới:** cổng vào (nam) → cây lớn (tâm) → khoảng trống tỏ tình (đông: cây phát sáng + ghế gỗ) → khoảng trống pha lê (bắc). Hộp quà mở đầu nằm trong nhóm "gift stage" riêng (hiện/ẩn bằng `visible`), che chuyển cảnh bằng chớp sáng.
- **Nhân vật (characters.ts):** Gấu (Nghị, khăn hồng đậm) & Thỏ (Hoa, khăn lavender + mũ len) dựng từ sphere/capsule, mắt to có highlight, má hồng; vật liệu `MeshPhysicalMaterial` sheen (lông mềm). Rig bằng nhóm pivot (đầu, tai, tay, chân). Animator procedural: idle thở + chớp mắt ngẫu nhiên, walk (đung đưa chân/tay + nhún), quay đầu nhìn nhau (slerp), vẫy tay, nhảy (thỏ), nghiêng đầu vào nhau, đưa tim. Di chuyển theo `CatmullRomCurve3`, `t` do GSAP điều khiển.
- **CameraRig:** mỗi shot khai báo `{target, direction, subjectRadius, fovHint}`; khoảng cách tính để chủ thể vừa khung cho cả dọc lẫn ngang (không bị cắt trên mobile). Chuyển shot bằng tween vị trí + target dọc đường cong; hỗ trợ dolly/zoom FOV.
- **Hậu kỳ:** `EffectComposer` + `UnrealBloomPass` (ngưỡng cao, cường độ thấp) + `OutputPass`, chỉ HIGH.

## 7 beat (nội dung chữ lấy nguyên văn từ brief, nằm trong `story.config.ts`)
1. **Gift** — nền tuyết mờ sương, hộp quà RoundedBox hồng + ruy băng vàng/nơ. UI: "Anh có một món quà nhỏ dành cho em…" / "A little Christmas surprise for you." ~~+ ô nhập tên~~ → **đã đổi theo yêu cầu người dùng (vòng 2): không cho nhập tên, cố định "Hoa," làm lời gọi chữ lớn; hộp quà nằm trong quả cầu tuyết thủy tinh lúc giờ xanh, camera đẩy chậm vào, vòm kính nhấc lên khi mở.** Nút "Mở món quà của anh" (hoặc chạm hộp) → khởi tạo audio → timeline: nơ lỏng → hộp rung → nắp bật → chùm sáng + bloom + tuyết dày lên → camera chui vào hộp → chớp trắng → khu vườn.
2. **Garden** — từ cận cảnh lùi ra toàn cảnh, dừng ở cây lớn. "Chào mừng em đến khu vườn Giáng Sinh của chúng mình." / "Welcome to our little Christmas world."
3. **Hearts** — gấu & thỏ đi cùng nhau trên lối tuyết, nhìn nhau, vẫy tay, phản ứng với sao rơi. "Giữa thế giới rộng lớn này, anh thật vui vì có em xuất hiện." / "Somehow, you became my favorite part of every day."
4. **Confession** — khoảng trống có cây phát sáng, ghế gỗ, hạt hình tim. Đi tới nhau → dừng → spotlight → gấu đưa trái tim nhỏ phát sáng → thỏ nhún nhảy vui → cảnh ấm và sáng dần. Hai câu theo brief. Không bịa lời/ngày/địa điểm.
5. **Letter** — phong thư 3D cream, sáp hồng, viền vàng bay tới camera; chạm → sáp vỡ (2 mảnh rơi) → nắp mở → `LoveLetter.vue` (bài thư tiếng Việt 200–300 chữ, viết ở implementation, theo đúng yêu cầu: anh–em, chân thành, nhắc lần tỏ tình đầu, hứa lắng nghe/ủng hộ/trân trọng, mong nhiều mùa Giáng Sinh; không bịa kỷ niệm). Nền vẫn chuyển động nhẹ dưới scrim. Nút "Anh còn một món quà nữa…".
6. **Crystal** — hộp quà thứ hai khác hẳn (champagne + ruy băng lavender, có ánh nội). Camera tiến tới → hộp phát sáng → mở → bùng sáng → trái tim pha lê bay lên, xoay, hạt bao quanh, nhịp sáng. "Đây là trái tim nhỏ anh muốn gửi tặng em." / "A little piece of my heart, just for you." Chạm tim → nhịp sáng mạnh hơn, camera zoom nhẹ → `SecretLetter.vue` (thư bí mật theo brief, sửa được trong config).
   - Trái tim: `Shape` hình tim bezier → `ExtrudeGeometry` bevel mịn, căn giữa; `MeshPhysicalMaterial` transmission/thickness/ior 1.45/iridescence nhẹ, attenuation hồng–champagne, env PMREM (`RoomEnvironment`); lõi emissive + point light hồng. LOW: bỏ transmission, dùng clearcoat + opacity + glow sprite.
7. **Finale** — tim bay lên trên cây → sóng sáng lan (ring shader) → đèn cây bật tuần tự → đèn vườn bật → tuyết rõ hơn → pháo hoa (pool Points additive, tái sử dụng) → camera crane-up + lùi ra toàn cảnh, hai nhân vật đứng cạnh nhau ở trung tâm. "Merry Christmas, Hoa ❤️" / "Anh mong chúng mình sẽ còn cùng nhau đón thật nhiều mùa Giáng Sinh nữa." / "With love, from Nghị." Nút: Xem lại · Bật/tắt nhạc · Bắt đầu lại.

**Nhịp độ:** mỗi beat chạy cinematic rồi hiện nút "Tiếp tục" khi chữ đã đọc xong → người xem tự điều chỉnh (8–12 phút gồm đọc thư). Thanh tiến trình 7 chấm phía trên, nhạc ở góc phải. **Replay** gọi `reset()` mọi beat + trả world về trạng thái đầu (không tạo lại WebGL); kiểm `renderer.info.memory` không tăng sau replay.

## UX, accessibility, độ tin cậy
- Loading screen: quả châu ornament SVG/CSS xoay nhẹ + % thật (font → build world theo bước → shader compile `renderer.compile`); mẫu piano tải nền, không chặn.
- Audio chỉ bắt đầu sau lần chạm đầu (nút mở quà); fade in/out; âm lượng theo beat; MusicToggle `aria-pressed`; lỗi tải → im lặng có thông báo nhẹ, không chặn.
- Mobile: `viewport-fit=cover`, `100dvh`, `env(safe-area-inset-*)`, `touch-action: none` trên canvas & `manipulation` trên nút (chặn zoom ngoài ý muốn mà không khóa zoom trợ năng), không overflow ngang, không phụ thuộc hover.
- A11y: HTML ngữ nghĩa, `aria-live="polite"` cho lời kể, focus chuyển tới nút chính mỗi beat, Enter/Space để tiếp tục, `<article>` cho thư, contrast ≥4.5:1, `prefers-reduced-motion`.
- **Fallback không WebGL** (phát hiện khi tạo context thất bại / context lost không khôi phục / `?fallback=1` để test): `FallbackStory.vue` — cùng 7 beat bằng minh họa SVG + CSS (cây, tuyết CSS ít hạt, trái tim SVG gradient), đủ thư và thư bí mật, nhạc vẫn chạy.
- Lỗi khởi tạo một object tùy chọn (vd. bloom, transmission) → hạ cấp và tiếp tục, không bao giờ treo màn loading.

## Các phase thực thi
0. Ghi 3 file .md vào folder, `git init`.
1. Scaffold Vite + Vue 3 + TS (`npm create vite@latest . -- --template vue-ts`), cài `three`, `@types/three`, `gsap`, `@fontsource/cormorant-garamond`, `@fontsource/be-vietnam-pro`, `@fontsource/dancing-script`, dev: `vitest`. Tokens, global CSS, director, story config, UI shell, loading screen, useAudio.
2. Engine: renderer, quality tier, CameraRig, environment, tuyết, cây lớn, khu vườn → chụp mobile/desktop trước khi đi tiếp.
3. Nhân vật + animator, hộp quà + picking, chuyển camera.
4. Đủ 7 beat trên timeline trung tâm, replay ổn định.
5. Thư chính, trái tim pha lê, thư bí mật, piano + SFX, pháo hoa, finale.
6. QA & tối ưu (mục Verification), sửa lỗi phát hiện được.
7. `vercel.json` (build `npm run build`, output `dist`, cache-control cho `/assets/*` immutable), hướng dẫn deploy. **Không tự chạy `vercel deploy`** — đó là thao tác công khai ra ngoài, sẽ hỏi người dùng trước.

## Verification
- `npx vue-tsc --noEmit` + `npx vitest run`: chuyển beat đúng thứ tự, không nhảy/lặp; replay về trạng thái đầu; tên người nhận cố định là Hoa (không có ô nhập); chọn tier; thư chính 200–300 chữ; mọi chuỗi trong config tồn tại.
- `npm run build` thành công, `npm run preview`.
- Dùng skill **agent-browser** trên bản preview: chụp từng beat ở 390×844 (mobile), 768×1024 (tablet), 1440×900 (desktop); chạy luồng chạm thật (mở quà → … → chạm tim → thư bí mật → finale → Xem lại); bật reduced-motion; chạy `?fallback=1`; đọc console (0 lỗi); đo FPS qua overlay `?debug=1` (fps + `renderer.info`) và so `renderer.info.memory` trước/sau replay. Ghi rõ: FPS đo trên máy dev/headless, **không phải** bằng chứng cho điện thoại thật.
- Lưu ảnh + `qa/visual-evidence.json` (comparison: `existing-system`, vì không có target image), chạy `node C:/Users/nghin/.claude/skills/ui-taste/scripts/verify-visual-evidence.mjs qa/visual-evidence.json`. Chạy pre-flight chống slop (đếm accent, radius, emoji, nhãn trùng).
- Báo cáo cuối: tính năng đã xong, cấu trúc, quyết định kỹ thuật, lệnh build/run, hướng dẫn Vercel, giới hạn còn lại (không có target image, chưa test trên điện thoại thật).
