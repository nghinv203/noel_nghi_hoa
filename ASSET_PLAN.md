# Asset Plan — A Christmas Garden for Hoa

Nguyên tắc: không ảnh thật, không model tải về, không nhạc thương mại. Phần lớn asset được tạo procedural ngay trong code.

| Nhóm | Nguồn | Ghi chú |
|---|---|---|
| Khu vườn, cây, nhà, đèn lồng, hoa, đồi, đá lát | Procedural (geometry Three.js) | Dùng InstancedMesh cho vật thể lặp lại |
| Gấu (Nghị), Thỏ (Hoa) | Procedural (sphere/capsule + pivot rig) | Thiết kế gốc, không dựa trên nhân vật có bản quyền |
| Hộp quà, phong thư, sáp, trái tim pha lê | Procedural (RoundedBox, Shape + Extrude) | Trái tim: vỏ MeshPhysicalMaterial trong mờ + iridescence (không transmission, xem TECHNICAL_ARCHITECTURE) |
| Quả cầu tuyết mở đầu (vòm kính, đế sơn mài, vòng đèn hạt) | Procedural (Sphere cắt đáy + shader fresnel, Cylinder, sprite) | Kính giả bằng fresnel + vệt phản chiếu, không khúc xạ |
| Tuyết, đom đóm, pháo hoa, hạt tim, sóng sáng | Shader GLSL tự viết | Không dùng texture ngoài |
| Texture glow / tim / tuyết mặt đất / giấy phong thư | Tạo lúc chạy | Không có file ảnh nào nên không cần nén KTX2 |
| Trời | Shader gradient | — |
| Font | @fontsource: Cormorant Garamond, Be Vietnam Pro, Dancing Script | SIL Open Font License 1.1; tự host, có subset tiếng Việt |
| Nhạc nền | Bản violin tự sáng tác (`src/audio/violinScore.ts`), âm sắc dây kéo cung tổng hợp bằng Web Audio (răng cưa + lọc + vibrato) | Tác phẩm gốc, không cần file mẫu, không cần ghi công |
| SFX (mở quà, lấp lánh, chuông, sáp vỡ, giấy, nhịp tim) | Tổng hợp bằng Web Audio | Không có file |
| Icon (nhạc, phát lại) | SVG tự vẽ inline | — |

## Thay nhạc
Đặt một file nhạc có bản quyền hợp lệ tại `public/audio/violin.mp3`. Ứng dụng sẽ tự dùng file đó thay cho bản tự sáng tác (xem `src/config/audio.config.ts`).

## Tải lũy tiến
- Bundle ban đầu: Vue + overlay + loading screen.
- Three.js, GSAP và engine được tải bằng dynamic import trong lúc màn loading hiển thị.
