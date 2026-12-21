"use client";

import { useEffect, useState } from "react";

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: "accepted" | "dismissed"; platform: string }>;
}

export default function PwaInstall() {
  const [installPrompt, setInstallPrompt] = useState<BeforeInstallPromptEvent | null>(null);
  const [installed, setInstalled] = useState(false);
  const [mobile, setMobile] = useState(false);

  useEffect(() => {
    setMobile(/Android|iPhone|iPad|iPod/i.test(navigator.userAgent));
    if (window.matchMedia("(display-mode: standalone)").matches || (navigator as Navigator & { standalone?: boolean }).standalone) {
      setInstalled(true);
    }

    const registerWorker = () => {
      if ("serviceWorker" in navigator) {
        void navigator.serviceWorker.register("/sw.js").catch(() => undefined);
      }
    };
    if (document.readyState === "complete") registerWorker();
    else window.addEventListener("load", registerWorker, { once: true });

    const handleBeforeInstall = (event: Event) => {
      event.preventDefault();
      setInstallPrompt(event as BeforeInstallPromptEvent);
    };
    const handleInstalled = () => {
      setInstalled(true);
      setInstallPrompt(null);
    };

    window.addEventListener("beforeinstallprompt", handleBeforeInstall);
    window.addEventListener("appinstalled", handleInstalled);
    return () => {
      window.removeEventListener("load", registerWorker);
      window.removeEventListener("beforeinstallprompt", handleBeforeInstall);
      window.removeEventListener("appinstalled", handleInstalled);
    };
  }, []);

  if (installed) return null;

  const install = async () => {
    if (!installPrompt) return;
    await installPrompt.prompt();
    const choice = await installPrompt.userChoice;
    if (choice.outcome === "accepted") setInstallPrompt(null);
  };

  return (
    <aside
      dir="rtl"
      style={{
        position: "fixed",
        right: 16,
        left: 16,
        bottom: 16,
        zIndex: 1000,
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 12,
        flexWrap: "wrap",
        border: "1px solid rgba(169, 145, 255, .45)",
        borderRadius: 14,
        padding: "12px 14px",
        color: "#fff",
        background: "rgba(20, 17, 36, .96)",
        boxShadow: "0 8px 28px rgba(0,0,0,.35)",
        fontSize: 14
      }}
    >
      <span>{mobile ? "ثبّت NEXORA على هاتفك للوصول السريع." : "ثبّت NEXORA كتطبيق على جهازك."}</span>
      {installPrompt ? (
        <button type="button" onClick={() => void install()} style={{ border: 0, borderRadius: 10, padding: "10px 14px", color: "#fff", background: "#6545d5", fontWeight: 700 }}>
          تثبيت التطبيق
        </button>
      ) : (
        <span style={{ color: "#c9bfff", fontSize: 12 }}>
          {mobile ? "من قائمة المتصفح ⋮ اختر «تثبيت التطبيق» أو «إضافة إلى الشاشة الرئيسية»." : "من قائمة Chrome أو Edge اختر «تثبيت NEXORA»."}
        </span>
      )}
    </aside>
  );
}
