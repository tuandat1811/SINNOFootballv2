"use client";
import Link from "next/link";
import { useActionState } from "react";
import { Alert, Field, Input } from "@/components/ui";
import { SubmitButton } from "@/components/submit-button";
import { forgotPassword, login, register, resetPassword, type FormState } from "./actions";

export function LoginForm({ next }: { next?: string }) {
  const [state, action] = useActionState<FormState, FormData>(login, undefined);
  return (
    <form action={action} className="space-y-4">
      <input type="hidden" name="next" value={next ?? "/"} />
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Mật khẩu">
        <Input name="password" type="password" autoComplete="current-password" required />
      </Field>
      {state?.error && <Alert>{state.error}</Alert>}
      <SubmitButton className="w-full" pendingText="Đang đăng nhập…">Đăng nhập</SubmitButton>
      <div className="flex justify-between text-sm">
        <Link href="/forgot-password" className="text-muted hover:text-brand-navy">Quên mật khẩu?</Link>
        <Link href="/register" className="font-semibold text-brand-red">Đăng ký</Link>
      </div>
    </form>
  );
}

export function RegisterForm() {
  const [state, action] = useActionState<FormState, FormData>(register, undefined);
  if (state?.message) return <Alert tone="green">{state.message}</Alert>;
  return (
    <form action={action} className="space-y-4">
      <Field label="Họ và tên">
        <Input name="full_name" autoComplete="name" required />
      </Field>
      <Field label="Số điện thoại">
        <Input name="phone" type="tel" autoComplete="tel" />
      </Field>
      <Field label="Email">
        <Input name="email" type="email" autoComplete="email" required />
      </Field>
      <Field label="Mật khẩu" hint="Tối thiểu 6 ký tự">
        <Input name="password" type="password" autoComplete="new-password" required minLength={6} />
      </Field>
      <Field label="Nhập lại mật khẩu">
        <Input name="password2" type="password" autoComplete="new-password" required />
      </Field>
      {state?.error && <Alert>{state.error}</Alert>}
      <SubmitButton className="w-full" pendingText="Đang đăng ký…">Đăng ký</SubmitButton>
      <p className="text-center text-sm text-muted">
        Đã có tài khoản? <Link href="/login" className="font-semibold text-brand-red">Đăng nhập</Link>
      </p>
    </form>
  );
}

export function ForgotForm() {
  const [state, action] = useActionState<FormState, FormData>(forgotPassword, undefined);
  return (
    <form action={action} className="space-y-4">
      <Field label="Email đã đăng ký">
        <Input name="email" type="email" required />
      </Field>
      {state?.error && <Alert>{state.error}</Alert>}
      {state?.message && <Alert tone="green">{state.message}</Alert>}
      <SubmitButton className="w-full">Gửi link đặt lại mật khẩu</SubmitButton>
      <p className="text-center text-sm">
        <Link href="/login" className="text-muted hover:text-brand-navy">← Quay lại đăng nhập</Link>
      </p>
    </form>
  );
}

export function ResetForm() {
  const [state, action] = useActionState<FormState, FormData>(resetPassword, undefined);
  return (
    <form action={action} className="space-y-4">
      <Field label="Mật khẩu mới">
        <Input name="password" type="password" autoComplete="new-password" required minLength={6} />
      </Field>
      <Field label="Nhập lại mật khẩu mới">
        <Input name="password2" type="password" autoComplete="new-password" required />
      </Field>
      {state?.error && <Alert>{state.error}</Alert>}
      <SubmitButton className="w-full">Đổi mật khẩu</SubmitButton>
    </form>
  );
}
