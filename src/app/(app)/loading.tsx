/**
 * Khung chờ hiện ngay khi bấm chuyển trang (được prefetch sẵn),
 * thay cho cảm giác "bấm mà không thấy gì" trong lúc server lấy dữ liệu.
 */
export default function Loading() {
  return (
    <div aria-busy="true" aria-label="Đang tải" className="animate-pulse">
      <div className="h-8 w-40 rounded-lg bg-line" />
      <div className="lg:grid lg:grid-cols-[minmax(0,1fr)_24rem] lg:gap-8">
        <div>
          <div className="mt-6 h-4 w-28 rounded bg-line" />
          <div className="mt-3 h-40 rounded-3xl bg-line/70" />
          <div className="mt-6 h-4 w-32 rounded bg-line" />
          <div className="mt-3 space-y-2">
            <div className="h-16 rounded-2xl bg-line/60" />
            <div className="h-16 rounded-2xl bg-line/60" />
          </div>
        </div>
        <div className="hidden lg:block">
          <div className="mt-6 h-4 w-28 rounded bg-line" />
          <div className="mt-3 h-56 rounded-2xl bg-line/60" />
        </div>
      </div>
    </div>
  );
}
