import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ActionForm } from "@/components/action-form";
import { CopyButton } from "@/components/copy-button";
import { SubmitButton } from "@/components/submit-button";
import { Alert, Badge, Card, Narrow, PageTitle } from "@/components/ui";
import { CircleCheck } from "lucide-react";
import { isMod, requireActive } from "@/lib/auth";
import { bankName } from "@/lib/banks";
import { formatDateTime, formatVND } from "@/lib/format";
import { confirmDue, rejectReport, reportPaid } from "../../actions";
import { getPayInfo } from "./pay-info";
import { SaveQrButton } from "./save-qr-button";

export const metadata: Metadata = { title: "Thanh toán" };

export default async function PayPage({ params }: PageProps<"/fund/pay/[id]">) {
  const { id } = await params;
  const me = await requireActive();
  const info = await getPayInfo(id, me);
  if (!info) notFound();
  const { due, settings, payer, content, qr } = info;
  const saveQr = <SaveQrButton href={`/fund/pay/${due.id}/qr`} name={`SINNO-${due.code}-QR`} />;
  const mine = due.member_id === me.id;
  const mod = isMod(me);
  // Người thu mở khoản đang chờ xác nhận của người khác: chỉ cần nút xác nhận, không cần mã QR
  const showQr = due.status === "unpaid" || (due.status === "pending" && (mine || !mod));

  return (
    <Narrow>
      <Link href="/fund" className="mb-3 inline-block text-sm text-muted">← Quỹ</Link>
      <PageTitle>Thanh toán</PageTitle>

      <Card className="text-center">
        <p className="text-sm text-muted">{due.title}</p>
        {!mine && payer && <p className="text-sm font-semibold">Của: {payer}</p>}
        <p className="font-display text-4xl font-bold text-brand-red">{formatVND(due.amount)}</p>
        <div className="mt-1">
          {due.status === "paid" && <Badge tone="green">Đã thanh toán</Badge>}
          {due.status === "pending" && <Badge tone="yellow">Chờ đội trưởng/admin xác nhận</Badge>}
          {due.status === "unpaid" && <Badge tone="red">Chưa thanh toán</Badge>}
        </div>

        {showQr &&
          (qr?.kind === "vietqr" ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr.url} alt="Mã VietQR" className="mx-auto mt-4 w-full max-w-72 rounded-2xl ring-1 ring-line" />
              {saveQr}
              <p className="mt-2 text-xs text-muted">
                Lưu ảnh QR → mở app ngân hàng → Quét QR → chọn ảnh vừa lưu. Số tiền và nội dung đã được điền sẵn.
              </p>
              <dl className="mt-4 space-y-2 text-left text-sm">
                <Row label="Ngân hàng" value={bankName(settings.bank_bin)} />
                <Row label="Số tài khoản" value={settings.bank_account!} copy />
                {settings.account_name && <Row label="Chủ tài khoản" value={settings.account_name} />}
                <Row label="Số tiền" value={String(due.amount)} display={formatVND(due.amount)} copy />
                <Row label="Nội dung" value={content} copy />
              </dl>
            </>
          ) : qr ? (
            <>
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img src={qr.url} alt="Mã QR nhận tiền" className="mx-auto mt-4 w-full max-w-72 rounded-2xl ring-1 ring-line" />
              {saveQr}
              <div className="mt-3">
                <Alert tone="yellow">Quét mã QR rồi tự nhập đúng số tiền và nội dung bên dưới.</Alert>
              </div>
              <dl className="mt-3 space-y-2 text-left text-sm">
                <Row label="Số tiền" value={String(due.amount)} display={formatVND(due.amount)} copy />
                <Row label="Nội dung" value={content} copy />
              </dl>
            </>
          ) : (
            <div className="mt-4">
              <Alert tone="yellow">Admin chưa cài đặt tài khoản nhận tiền. Vui lòng liên hệ admin.</Alert>
            </div>
          ))}

        {/* Bước 1: người đóng tự báo đã chuyển */}
        {due.status === "unpaid" && mine && (
          <ActionForm action={reportPaid} className="mt-4">
            <input type="hidden" name="due_id" value={due.id} />
            <SubmitButton className="w-full">
              <CircleCheck className="size-4" /> Đã đóng tiền
            </SubmitButton>
            <p className="mt-1.5 text-xs text-muted">Bấm sau khi chuyển khoản xong. Đội trưởng/admin sẽ kiểm tra và xác nhận.</p>
          </ActionForm>
        )}
        {due.status === "pending" && mine && !mod && (
          <p className="mt-4 text-sm text-muted">Bạn đã báo đóng. Khoản này hoàn tất khi đội trưởng/admin xác nhận.</p>
        )}

        {/* Bước 2: đội trưởng / admin xác nhận đã nhận tiền */}
        {due.status === "pending" && mod && (
          <div className="mt-4 space-y-2">
            <p className="text-sm text-muted">
              {mine ? "Bạn" : payer || "Người này"} đã báo chuyển khoản
              {due.reported_at && <> lúc {formatDateTime(due.reported_at)}</>}. Kiểm tra tài khoản với nội dung <b>SINNO {due.code}</b>.
            </p>
            <ActionForm action={confirmDue}>
              <input type="hidden" name="due_id" value={due.id} />
              <input type="hidden" name="from" value="pending" />
              <SubmitButton className="w-full">
                <CircleCheck className="size-4" /> Xác nhận đã thu
              </SubmitButton>
            </ActionForm>
            <ActionForm action={rejectReport}>
              <input type="hidden" name="due_id" value={due.id} />
              <SubmitButton className="w-full" variant="ghost" confirm="Chưa thấy tiền về? Khoản này sẽ trở về chưa đóng và người đóng được báo lại.">
                Chưa nhận được tiền
              </SubmitButton>
            </ActionForm>
          </div>
        )}
      </Card>
    </Narrow>
  );
}

function Row({ label, value, display, copy }: { label: string; value: string; display?: string; copy?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-2 rounded-xl bg-canvas px-3 py-2">
      <dt className="text-muted">{label}</dt>
      <dd className="flex items-center gap-1 font-semibold">
        {display ?? value}
        {copy && <CopyButton value={value} />}
      </dd>
    </div>
  );
}
