// Nạp trước máy chủ trận đã build (node --import): đồng hồ và hẹn giờ của tiến trình chạy nhanh gấp NHANH lần, mã máy chủ giữ nguyên.
const K = Number(process.env.NHANH || 1), real = performance.now.bind(performance), begun = real();
if (!(K >= 1)) throw new Error('NHANH phải từ 1 trở lên');
Object.defineProperty(performance, 'now', { value: () => begun + (real() - begun) * K });
for (const name of ['setTimeout', 'setInterval']) { const own = globalThis[name]; globalThis[name] = (run, ms = 0, ...rest) => own(run, ms / K, ...rest); }
