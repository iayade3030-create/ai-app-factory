"use client";

import { useMemo, useState } from "react";

type Conversation = {
  id: string;
  name: string;
  time: string;
  message: string;
  product: string;
  draft: string;
  status: "pending" | "approved" | "rejected";
};

const initialConversations: Conversation[] = [
  {
    id: "C-1042",
    name: "زبون تجريبي 1",
    time: "منذ 4 دقائق",
    message: "سلام، عندكم شحن Free Fire؟ وشحال 220 جوهرة؟",
    product: "شحن Free Fire",
    draft: "وعليكم السلام! نعم، نوفر شحن Free Fire. أرسل لي Player ID وسأتحقق من السعر والتوفر قبل تأكيد الطلب.",
    status: "pending",
  },
  {
    id: "C-1041",
    name: "زبون تجريبي 2",
    time: "منذ 18 دقيقة",
    message: "نحتاج بطاقة Google Play أمريكية 10 دولار، متوفرة؟",
    product: "Google Play",
    draft: "أهلاً بك! وصلني طلبك لبطاقة Google Play أمريكية بقيمة 10$. سأتحقق من المخزون والسعر ثم أعود إليك بالتأكيد.",
    status: "pending",
  },
  {
    id: "C-1039",
    name: "زبون تجريبي 3",
    time: "منذ ساعة",
    message: "بعثتلك وصل الدفع، ابعثلي الكود الآن.",
    product: "طلب يحتاج مراجعة الدفع",
    draft: "شكراً لإرسال الوصل. سأراجع عملية الدفع أولاً، وبعد التأكد منها أؤكد لك الطلب وأرسل المنتج.",
    status: "pending",
  },
];

const products = [
  { name: "شحن Free Fire", note: "يتطلب Player ID والتحقق من السعر والمخزون" },
  { name: "شحن PUBG", note: "يتطلب Player ID والتحقق من السعر والمخزون" },
  { name: "Google Play", note: "تحديد البلد والفئة قبل تأكيد الطلب" },
  { name: "iTunes", note: "تحديد البلد والفئة قبل تأكيد الطلب" },
  { name: "Flexy", note: "تأكيد رقم الهاتف والمبلغ قبل التنفيذ" },
  { name: "بطاقات الإنترنت", note: "التحقق من النوع والمخزون" },
];

export default function InboxAssistantPage() {
  const [items, setItems] = useState(initialConversations);
  const [selectedId, setSelectedId] = useState(initialConversations[0].id);
  const [editedDrafts, setEditedDrafts] = useState<Record<string, string>>({});
  const selected = items.find((item) => item.id === selectedId) ?? items[0];
  const pendingCount = useMemo(() => items.filter((item) => item.status === "pending").length, [items]);

  function updateStatus(id: string, status: Conversation["status"]) {
    setItems((current) => current.map((item) => item.id === id ? { ...item, status } : item));
  }

  if (!selected) {
    return <main dir="rtl" className="min-h-screen bg-slate-950 p-8 text-white"><h1 className="text-2xl font-bold">صندوق Nexora</h1><p className="mt-3 text-slate-300">لا توجد رسائل في قائمة التجربة حالياً.</p></main>;
  }

  return (
    <main dir="rtl" className="min-h-screen bg-slate-950 text-slate-100">
      <div className="mx-auto max-w-7xl px-4 py-8 sm:px-6 lg:px-8">
        <header className="flex flex-col gap-4 border-b border-slate-800 pb-6 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <p className="text-sm font-semibold tracking-wide text-cyan-400">NEXORA • SALES ASSISTANT</p>
            <h1 className="mt-2 text-3xl font-bold">مساعد رسائل الزبائن</h1>
            <p className="mt-2 text-sm text-slate-400">مراجعة الردود والطلبات قبل اعتمادها.</p>
          </div>
          <div className="rounded-xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-200">
            وضع تجريبي — لا يوجد اتصال مباشر بفيسبوك أو إرسال فعلي بعد.
          </div>
        </header>

        <section className="mt-6 grid gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">رسائل تنتظر موافقتك</p>
            <p className="mt-2 text-3xl font-bold">{pendingCount}</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">ردود معتمدة محلياً</p>
            <p className="mt-2 text-3xl font-bold text-emerald-400">{items.filter((item) => item.status === "approved").length}</p>
          </div>
          <div className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
            <p className="text-sm text-slate-400">تحتاج مراجعة يدوية</p>
            <p className="mt-2 text-3xl font-bold text-amber-300">{items.filter((item) => item.product.includes("مراجعة")).length}</p>
          </div>
        </section>

        <section className="mt-6 grid gap-6 lg:grid-cols-[0.9fr_1.4fr]">
          <aside className="rounded-2xl border border-slate-800 bg-slate-900 p-4">
            <div className="mb-4 flex items-center justify-between">
              <h2 className="font-bold">قائمة المحادثات</h2>
              <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">{items.length} تجريبية</span>
            </div>
            <div className="space-y-2">
              {items.map((item) => (
                <button key={item.id} onClick={() => setSelectedId(item.id)} className={`w-full rounded-xl border p-4 text-right transition ${selectedId === item.id ? "border-cyan-500 bg-cyan-500/10" : "border-slate-800 bg-slate-950 hover:border-slate-600"}`}>
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold">{item.name}</span>
                    <span className="text-xs text-slate-500">{item.time}</span>
                  </div>
                  <p className="mt-2 line-clamp-2 text-sm text-slate-400">{item.message}</p>
                  <div className="mt-3 flex items-center justify-between gap-2">
                    <span className="text-xs text-cyan-300">{item.product}</span>
                    <span className={`text-xs ${item.status === "pending" ? "text-amber-300" : item.status === "approved" ? "text-emerald-300" : "text-rose-300"}`}>{item.status === "pending" ? "بانتظارك" : item.status === "approved" ? "موافق عليه محلياً" : "مرفوض"}</span>
                  </div>
                </button>
              ))}
            </div>
          </aside>

          <div className="space-y-6">
            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <p className="text-xs text-slate-500">{selected.id}</p>
                  <h2 className="mt-1 text-xl font-bold">{selected.name}</h2>
                </div>
                <span className="rounded-full bg-slate-800 px-3 py-1 text-xs text-slate-300">{selected.product}</span>
              </div>
              <div className="mt-5 rounded-xl bg-slate-950 p-4">
                <p className="mb-2 text-xs font-semibold text-slate-500">رسالة الزبون</p>
                <p className="leading-7">{selected.message}</p>
              </div>
              <label className="mt-5 block text-sm font-semibold" htmlFor="draft">الرد المقترح — يمكنك تعديله قبل الموافقة</label>
              <textarea id="draft" value={editedDrafts[selected.id] ?? selected.draft} onChange={(event) => setEditedDrafts((current) => ({ ...current, [selected.id]: event.target.value }))} rows={5} className="mt-2 w-full rounded-xl border border-slate-700 bg-slate-950 p-4 leading-7 text-slate-100 outline-none focus:border-cyan-500" />
              <div className="mt-4 flex flex-wrap gap-3">
                <button onClick={() => updateStatus(selected.id, "approved")} disabled={selected.status === "approved"} className="rounded-xl bg-emerald-600 px-5 py-3 text-sm font-bold text-white transition hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40">موافقة على الرد</button>
                <button onClick={() => updateStatus(selected.id, "rejected")} className="rounded-xl border border-rose-500/40 px-5 py-3 text-sm font-semibold text-rose-300 hover:bg-rose-500/10">رفض الرد</button>
                <button onClick={() => updateStatus(selected.id, "pending")} className="rounded-xl border border-slate-700 px-5 py-3 text-sm text-slate-300 hover:bg-slate-800">إعادة للمراجعة</button>
              </div>
              {selected.status === "approved" && <p className="mt-4 rounded-lg border border-emerald-500/20 bg-emerald-500/10 p-3 text-sm text-emerald-200">تم اعتماد الرد في واجهة التجربة فقط. لن يتم إرساله حتى نربط قناة المراسلة ونفعّل الإرسال بموافقتك.</p>}
            </section>

            <section className="rounded-2xl border border-slate-800 bg-slate-900 p-5">
              <h2 className="font-bold">كتالوج المنتجات الأولي</h2>
              <p className="mt-1 text-sm text-slate-400">هذه أنواع المنتجات التي سيستخدمها المساعد عند فهم طلبات الزبائن.</p>
              <div className="mt-4 grid gap-3 sm:grid-cols-2">
                {products.map((product) => <div key={product.name} className="rounded-xl border border-slate-800 bg-slate-950 p-4"><p className="font-semibold">{product.name}</p><p className="mt-1 text-xs leading-6 text-slate-400">{product.note}</p></div>)}
              </div>
            </section>
          </div>
        </section>

        <footer className="mt-8 border-t border-slate-800 pt-5 text-xs leading-6 text-slate-500">
          الأمان: لن يُرسل أي رد، ولن يُسلّم أي كود أو شحن، قبل موافقتك الصريحة. لا تضع كلمات مرور أو رموز جلسات Facebook في هذه الصفحة.
        </footer>
      </div>
    </main>
  );
}
