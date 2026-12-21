"use client";

import { useState } from "react";

type Result = {
  success?: boolean;
  error?: string;
  metaCode?: number | null;
  metaSubcode?: number | null;
  metaMessage?: string;
  subscribedFields?: string[];
  subscriptions?: Array<{ id?: string; name?: string; subscribed_fields?: string[] }>;
};

export default function MessengerSetupPage() {
  const [secret, setSecret] = useState("");
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<Result | null>(null);

  async function run(action: "subscribe" | "check") {
    if (!secret.trim()) {
      setResult({ error: "أدخل مفتاح إعداد NEXORA أولاً." });
      return;
    }
    setBusy(true);
    setResult(null);
    try {
      const response = await fetch("/api/messenger/subscribe", {
        method: action === "subscribe" ? "POST" : "GET",
        headers: { "x-nexora-setup-secret": secret },
        cache: "no-store",
      });
      const data = (await response.json()) as Result;
      setResult(data);
    } catch {
      setResult({ error: "تعذر الاتصال بالخادم. حاول مرة أخرى." });
    } finally {
      setBusy(false);
    }
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-950 px-5 py-12 text-white">
      <div className="mx-auto max-w-2xl">
        <p className="text-sm font-semibold tracking-widest text-cyan-300">NEXORA · MESSENGER</p>
        <h1 className="mt-3 text-3xl font-bold">إعداد ربط صفحة فيسبوك</h1>
        <p className="mt-3 leading-8 text-slate-300">
          اشترك تطبيق NEXORA في أحداث Messenger الخاصة بصفحتك. يستخدم هذا الإجراء
          pages_manage_metadata لإدارة اشتراك Webhooks، ولا يعرض رمز الوصول للصفحة.
        </p>

        <section className="mt-8 rounded-2xl border border-slate-700 bg-slate-900 p-6">
          <label htmlFor="setup-secret" className="mb-2 block text-sm text-slate-300">
            مفتاح إعداد NEXORA
          </label>
          <input
            id="setup-secret"
            type="password"
            autoComplete="off"
            value={secret}
            onChange={(event) => setSecret(event.target.value)}
            placeholder="أدخل NEXORA_SETUP_SECRET"
            className="w-full rounded-xl border border-slate-600 bg-slate-950 px-4 py-3 outline-none focus:border-cyan-400"
          />
          <div className="mt-5 flex flex-wrap gap-3">
            <button
              type="button"
              disabled={busy}
              onClick={() => run("subscribe")}
              className="rounded-xl bg-cyan-400 px-5 py-3 font-bold text-slate-950 disabled:opacity-50"
            >
              {busy ? "جارٍ التنفيذ..." : "ربط الصفحة والاشتراك"}
            </button>
            <button
              type="button"
              disabled={busy}
              onClick={() => run("check")}
              className="rounded-xl border border-slate-600 px-5 py-3 font-semibold disabled:opacity-50"
            >
              التحقق من الاشتراك
            </button>
          </div>
        </section>

        <section aria-live="polite" className="mt-6 rounded-2xl border border-slate-700 bg-slate-900 p-6">
          <h2 className="font-bold">نتيجة العملية</h2>
          {!result && <p className="mt-2 text-slate-400">لم يتم تنفيذ أي إجراء بعد.</p>}
          {result?.success && (
            <div className="mt-3 space-y-2 text-emerald-300">
              <p className="font-semibold">
                {result.subscribedFields ? "تم إرسال طلب الاشتراك بنجاح إلى Meta." : "تم جلب حالة الاشتراك."}
              </p>
              {result.subscribedFields && <p>الحقول المطلوبة: {result.subscribedFields.join(", ")}</p>}
              {result.subscriptions?.map((item, index) => (
                <div key={item.id ?? index} className="rounded-lg bg-slate-800 p-3 text-sm text-slate-200">
                  <p>{item.name ?? "التطبيق المشترك"}</p>
                  <p>{item.subscribed_fields?.join(", ") ?? "تعرض Meta بيانات الاشتراك المتاحة."}</p>
                </div>
              ))}
              {result.subscriptions?.length === 0 && (
                <p className="text-amber-300">لم تُرجع Meta أي اشتراكات لهذه الصفحة حتى الآن.</p>
              )}
            </div>
          )}
          {result?.error && (
            <div className="mt-3 space-y-2 text-rose-300">
              <p>{result.error}</p>
              {result.metaMessage && <p className="text-sm">تفاصيل Meta: {result.metaMessage}</p>}
              {result.metaCode != null && <p className="text-sm">رمز الخطأ: {result.metaCode}</p>}
              {result.metaSubcode != null && <p className="text-sm">الرمز الفرعي: {result.metaSubcode}</p>}
            </div>
          )}
        </section>

        <p className="mt-6 text-sm leading-7 text-slate-400">
          لا تسجل مفتاح الإعداد أو رمز وصول الصفحة في الفيديو. سجّل فقط خطوات الضغط والنتيجة،
          مع إخفاء أي أسرار أو بيانات شخصية.
        </p>
      </div>
    </main>
  );
}
