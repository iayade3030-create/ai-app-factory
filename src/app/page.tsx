"use client";

import { ChangeEvent, FormEvent, useEffect, useMemo, useState } from "react";

type AndroidSpec = {
  appName: string;
  packageId: string;
  language: "ar" | "en";
  primaryColor: string;
  screens: Array<{ id: string; title: string; components: Array<{ type: string; label: string }> }>;
};

function isAndroidSpec(value: unknown): value is AndroidSpec {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const spec = value as Record<string, unknown>;
  if (typeof spec.appName !== "string" || typeof spec.packageId !== "string") return false;
  if (spec.language !== "ar" && spec.language !== "en") return false;
  if (typeof spec.primaryColor !== "string" || !/^#[0-9a-f]{6}$/i.test(spec.primaryColor)) return false;
  if (!Array.isArray(spec.screens) || spec.screens.length < 1 || spec.screens.length > 5) return false;
  return spec.screens.every((screen) =>
    typeof screen === "object" && screen !== null && !Array.isArray(screen) &&
    typeof screen.id === "string" && typeof screen.title === "string" &&
    Array.isArray(screen.components) && screen.components.length <= 12 &&
    screen.components.every((component: unknown) =>
      typeof component === "object" && component !== null && !Array.isArray(component) &&
      typeof (component as Record<string, unknown>).type === "string" &&
      typeof (component as Record<string, unknown>).label === "string"
    )
  );
}

type GodotSpec = {
  gameName: string;
  summary: string;
  theme: "neon" | "forest" | "sunset";
  difficulty: "easy" | "normal" | "hard";
  platformCount: number;
  coinCount: number;
  hazardCount: number;
  levelLength: number;
};

function isGodotSpec(value: unknown): value is GodotSpec {
  if (typeof value !== "object" || value === null || Array.isArray(value)) return false;
  const spec = value as Record<string, unknown>;
  return typeof spec.gameName === "string" && spec.gameName.length >= 2 && spec.gameName.length <= 40 &&
    typeof spec.summary === "string" && spec.summary.length >= 4 && spec.summary.length <= 180 &&
    (spec.theme === "neon" || spec.theme === "forest" || spec.theme === "sunset") &&
    (spec.difficulty === "easy" || spec.difficulty === "normal" || spec.difficulty === "hard") &&
    Number.isInteger(spec.platformCount) && Number(spec.platformCount) >= 3 && Number(spec.platformCount) <= 8 &&
    Number.isInteger(spec.coinCount) && Number(spec.coinCount) >= 4 && Number(spec.coinCount) <= 12 &&
    Number.isInteger(spec.hazardCount) && Number(spec.hazardCount) >= 0 && Number(spec.hazardCount) <= 5 &&
    Number.isInteger(spec.levelLength) && Number(spec.levelLength) >= 1400 && Number(spec.levelLength) <= 2600;
}

type Project = {
  id: string;
  name: string;
  prompt: string;
  html: string;
  updatedAt: string;
};


type Account = { id: string; email: string; displayName: string };
type AccountUsage = { limit: number; used: number; remaining: number; resetAt: string };

const STORAGE_KEY = "nexora-projects-v1";
const ANDROID_SPEC_KEY = "nexora-android-spec-v1";
const GODOT_SPEC_KEY = "nexora-godot-spec-v1";

const copy = {
  ar: {
    navWorkspace: "مساحة العمل",
    navProjects: "مشاريعي",
    navSettings: "الإعدادات",
    available: "استوديو الذكاء الاصطناعي",
    headingOne: "فكرتك تستحق أن",
    headingTwo: "تصبح حقيقة.",
    intro: "صف ما تريد بناءه، وسنحوّل فكرتك إلى نموذج ويب يمكنك معاينته وتنزيله.",
    promptLabel: "ما الذي تريد ابتكاره؟",
    webMode: "نموذج ويب",
    androidMode: "تطبيق Android",
    gameMode: "لعبة 2D",
    gameGenerating: "جارٍ تصميم اللعبة...",
    gamePreviewNote: "خطة لعبة 2D أنشأها الذكاء الاصطناعي ضمن عناصر آمنة.",
    gameSpecTitle: "خطة اللعبة",
    gameSummaryLabel: "فكرة المرحلة",
    platformCountLabel: "المنصات",
    coinCountLabel: "العملات",
    hazardCountLabel: "المخاطر",
    levelLengthLabel: "طول المرحلة",
    downloadGameSpec: "تنزيل مواصفات اللعبة",
    downloadGameProject: "تنزيل مشروع Godot",
    gameApkGuideBody: "لبناء APK تجريبي بنفس الخطة، نزّل JSON ثم افتح سير عمل Godot في GitHub واختر Run workflow والصق JSON في game_spec. الناتج نسخة Debug للتجربة ويتطلب صلاحية Actions في المستودع.",

    androidGenerating: "جارٍ تصميم تطبيق Android...",
    androidPreviewNote: "مواصفات أولية لتطبيق Android. لم يتم إنشاء APK مخصص بعد.",
    androidSpecTitle: "مواصفات التطبيق",
    phonePreview: "معاينة مباشرة على الهاتف",
    screenNavigation: "التنقل بين الشاشات",
    packageIdLabel: "معرّف الحزمة",
    screensLabel: "الشاشات",
    componentsLabel: "العناصر",
    downloadAndroid: "تنزيل مشروع Android",
    downloadAndroidSpec: "تنزيل مواصفات APK",
    apkGuideTitle: "كيف تحصل على APK مخصص؟",
    apkGuideBody: "نزّل ملف المواصفات، ثم افتح سير عمل Android في GitHub واختر Run workflow والصق محتوى JSON في android_spec. بعد نجاح البناء نزّل nexora-android-custom-debug. يتطلب ذلك صلاحية تشغيل Actions في المستودع؛ الملف الناتج نسخة Debug غير موقعة.",
    apkGuideOpen: "فتح سير عمل بناء APK",
    exportingAndroid: "جارٍ تجهيز ملفات Android...",
    godotStarter: "تنزيل لعبة Godot 2D مخصصة",
    exportingGodot: "جارٍ تجهيز مشروع اللعبة...",
    godotApkGuideBody: "لبناء APK تجريبي قابل للتثبيت، افتح سير عمل Godot في GitHub واختر Run workflow. يتطلب ذلك صلاحية تشغيل Actions في المستودع؛ الناتج نسخة Debug للتجربة وليس إصداراً للنشر.",
    godotApkGuideOpen: "بناء APK للعبة",
    gameTheme: "نمط اللعبة",
    themeNeon: "نيون",
    themeForest: "غابة",
    themeSunset: "غروب",
    gameDifficulty: "الصعوبة",
    difficultyEasy: "سهل",
    difficultyNormal: "متوسط",
    difficultyHard: "صعب",
    placeholder: "مثال: تطبيق لإدارة المهام اليومية باللغة العربية، بواجهة هادئة وقائمة مهام قابلة للتأشير...",
    create: "أنشئ مشروعي",
    generating: "جارٍ إنشاء النموذج...",
    promptHint: "اكتب وصفاً واضحاً بالعربية أو الإنجليزية.",
    projectCount: "مشاريعك",
    emptyTitle: "مساحة العمل تبدأ بفكرة",
    emptyDescription: "أنشئ نموذجك الأول وسيظهر هنا محفوظاً على هذا الجهاز.",
    preview: "معاينة",
    download: "تنزيل HTML",
    deleteProject: "حذف",
    confirmDelete: "هل تريد حذف هذا المشروع نهائياً من هذا الجهاز؟",
    exportBackup: "نسخ احتياطي",
    importBackup: "استعادة نسخة",
    backupDone: "تم استيراد المشاريع بنجاح.",
    backupInvalid: "ملف النسخة الاحتياطية غير صالح أو حجمه كبير.",
    newProject: "مشروع جديد",
    previewTitle: "معاينة النموذج",
    previewNote: "هذه معاينة HTML تعمل داخل إطار معزول. لم يتم بناء APK.",
    noPreview: "أنشئ مشروعاً لعرض المعاينة",
    savedLocally: "محفوظ على هذا الجهاز",
    stagesTitle: "ما الذي يعمل الآن؟",
    stageOne: "إنشاء نموذج ويب عبر مزود AI متوافق مع OpenAI",
    stageTwo: "معاينة معزولة وتنزيل ملف HTML",
    stageThree: "مشاريع محفوظة في هذا المتصفح فقط",
    laterTitle: "يتطلب ربط خدمات",
    laterBody: "تسجيل الحسابات، التخزين السحابي، البناء التلقائي لكل مستخدم، توقيع إصدارات النشر، والألعاب ثلاثية الأبعاد ما زالت قيد التطوير.",
    apiError: "تعذّر إنشاء المشروع.",
    nameFallback: "مشروع جديد",
    language: "English",
  },
  en: {
    navWorkspace: "Workspace",
    navProjects: "My projects",
    navSettings: "Settings",
    available: "AI APP STUDIO",
    headingOne: "Your idea deserves",
    headingTwo: "to become real.",
    intro: "Describe what you want to build and turn it into a web prototype you can preview and download.",
    promptLabel: "What do you want to create?",
    webMode: "Web prototype",
    androidMode: "Android app",
    gameMode: "2D game",
    gameGenerating: "Designing game...",
    gamePreviewNote: "An AI-created 2D game plan using a restricted set of safe options.",
    gameSpecTitle: "Game plan",
    gameSummaryLabel: "Level concept",
    platformCountLabel: "Platforms",
    coinCountLabel: "Coins",
    hazardCountLabel: "Hazards",
    levelLengthLabel: "Level length",
    downloadGameSpec: "Download game spec",
    downloadGameProject: "Download Godot project",
    gameApkGuideBody: "To build a test APK from this exact plan, download the JSON, open the Godot workflow in GitHub, choose Run workflow, and paste the JSON into game_spec. The debug build requires repository Actions access.",

    androidGenerating: "Designing Android app...",
    androidPreviewNote: "Initial Android specification. A custom APK has not been built yet.",
    androidSpecTitle: "App specification",
    phonePreview: "Live phone preview",
    screenNavigation: "Screen navigation",
    packageIdLabel: "Package ID",
    screensLabel: "Screens",
    componentsLabel: "Components",
    downloadAndroid: "Download Android project",
    downloadAndroidSpec: "Download APK spec",
    apkGuideTitle: "How to get a custom APK",
    apkGuideBody: "Download the specification, open the Android workflow in GitHub, choose Run workflow, and paste the JSON contents into android_spec. After a successful build, download nexora-android-custom-debug. Repository Actions access is required; this is an unsigned debug build.",
    apkGuideOpen: "Open APK build workflow",
    exportingAndroid: "Preparing Android files...",
    godotStarter: "Download Godot 2D game starter",
    exportingGodot: "Preparing game project...",
    godotApkGuideBody: "To build an installable test APK, open the Godot workflow in GitHub and choose Run workflow. Repository Actions access is required; the result is a debug build for testing, not a store release.",
    godotApkGuideOpen: "Build game APK",
    gameTheme: "Game theme",
    themeNeon: "Neon",
    themeForest: "Forest",
    themeSunset: "Sunset",
    gameDifficulty: "Difficulty",
    difficultyEasy: "Easy",
    difficultyNormal: "Normal",
    difficultyHard: "Hard",
    placeholder: "Example: A calm daily task manager with a checklist, progress indicator, and a warm color palette...",
    create: "Create my project",
    generating: "Generating prototype...",
    promptHint: "Describe your idea in Arabic or English.",
    projectCount: "Your projects",
    emptyTitle: "Your workspace starts with an idea",
    emptyDescription: "Create your first prototype and it will be saved in this browser.",
    preview: "Preview",
    download: "Download HTML",
    deleteProject: "Delete",
    confirmDelete: "Permanently delete this project from this device?",
    exportBackup: "Export backup",
    importBackup: "Import backup",
    backupDone: "Projects imported successfully.",
    backupInvalid: "The backup file is invalid or too large.",
    newProject: "New project",
    previewTitle: "Prototype preview",
    previewNote: "Isolated HTML preview. No APK has been built.",
    noPreview: "Create a project to see its preview",
    savedLocally: "Saved on this device",
    stagesTitle: "Available now",
    stageOne: "Generate a web prototype through an OpenAI-compatible AI provider",
    stageTwo: "Sandboxed preview and HTML download",
    stageThree: "Projects saved in this browser only",
    laterTitle: "External services required",
    laterBody: "Accounts, cloud storage, automatic per-user builds, production signing, and 3D games are still under development.",
    apiError: "Could not create the project.",
    nameFallback: "Untitled project",
    language: "العربية",
  },
};

export default function Home() {
  const [language, setLanguage] = useState<"ar" | "en">("ar");
  const [prompt, setPrompt] = useState("");
  const [mode, setMode] = useState<"web" | "android" | "game">("web");
  const [androidSpec, setAndroidSpec] = useState<AndroidSpec | null>(null);
  const [godotSpec, setGodotSpec] = useState<GodotSpec | null>(null);
  const [activeAndroidScreen, setActiveAndroidScreen] = useState(0);
  const [exportingAndroid, setExportingAndroid] = useState(false);
  const [exportingGodot, setExportingGodot] = useState(false);
  const [godotTheme, setGodotTheme] = useState<"neon" | "forest" | "sunset">("neon");
  const [godotDifficulty, setGodotDifficulty] = useState<"easy" | "normal" | "hard">("normal");
  const [projects, setProjects] = useState<Project[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [account, setAccount] = useState<Account | null>(null);
  const [accountUsage, setAccountUsage] = useState<AccountUsage | null>(null);
  const [authOpen, setAuthOpen] = useState(false);
  const [authMode, setAuthMode] = useState<"login" | "register">("login");
  const [authEmail, setAuthEmail] = useState("");
  const [authPassword, setAuthPassword] = useState("");
  const [authName, setAuthName] = useState("");
  const [authBusy, setAuthBusy] = useState(false);
  const [authMessage, setAuthMessage] = useState("");
  const [cloudLoading, setCloudLoading] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const t = copy[language];
  const direction = language === "ar" ? "rtl" : "ltr";
  const selectedProject = useMemo(
    () => projects.find((project) => project.id === selectedId) ?? null,
    [projects, selectedId],
  );

  async function refreshAccountUsage() {
    try {
      const response = await fetch("/api/usage", { cache: "no-store" });
      if (!response.ok) {
        setAccountUsage(null);
        return;
      }
      const result: unknown = await response.json();
      if (typeof result !== "object" || result === null || !("quota" in result) ||
          typeof result.quota !== "object" || result.quota === null) {
        setAccountUsage(null);
        return;
      }
      const quota = result.quota as Record<string, unknown>;
      if (typeof quota.limit !== "number" || typeof quota.used !== "number" ||
          typeof quota.remaining !== "number" || typeof quota.resetAt !== "string") {
        setAccountUsage(null);
        return;
      }
      setAccountUsage({
        limit: quota.limit,
        used: quota.used,
        remaining: quota.remaining,
        resetAt: quota.resetAt,
      });
    } catch {
      setAccountUsage(null);
    }
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      try {
        const saved = window.localStorage.getItem(STORAGE_KEY);
        if (saved) {
          const parsed: unknown = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            const validProjects = parsed.filter(
              (project): project is Project =>
                typeof project?.id === "string" &&
                typeof project?.name === "string" &&
                typeof project?.prompt === "string" &&
                typeof project?.html === "string" &&
                typeof project?.updatedAt === "string",
            );
            setProjects(validProjects);
            if (validProjects.length) setSelectedId(validProjects[0].id);
          }
        }
      } catch {
        window.localStorage.removeItem(STORAGE_KEY);
      }
      try {
        const savedSpec = window.localStorage.getItem(ANDROID_SPEC_KEY);
        if (savedSpec) {
          const parsedSpec: unknown = JSON.parse(savedSpec);
          if (isAndroidSpec(parsedSpec)) { setAndroidSpec(parsedSpec); setActiveAndroidScreen(0); }
          else window.localStorage.removeItem(ANDROID_SPEC_KEY);
        }
      } catch {
        window.localStorage.removeItem(ANDROID_SPEC_KEY);
      }
      try {
        const savedGameSpec = window.localStorage.getItem(GODOT_SPEC_KEY);
        if (savedGameSpec) {
          const parsedGameSpec: unknown = JSON.parse(savedGameSpec);
          if (isGodotSpec(parsedGameSpec)) { setGodotSpec(parsedGameSpec); setGodotTheme(parsedGameSpec.theme); setGodotDifficulty(parsedGameSpec.difficulty); }
          else window.localStorage.removeItem(GODOT_SPEC_KEY);
        }
      } catch {
        window.localStorage.removeItem(GODOT_SPEC_KEY);
      }
    }, 0);
    return () => window.clearTimeout(timer);
  }, []);


  async function syncCloudProjects(localProjects: Project[]) {
    setCloudLoading(true);
    try {
      const response = await fetch("/api/projects", { cache: "no-store" });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok || typeof result !== "object" || result === null || !("projects" in result) || !Array.isArray(result.projects)) {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error
          : (language === "ar" ? "تعذرت مزامنة المشاريع السحابية." : "Could not sync cloud projects.");
        throw new Error(message);
      }

      const cloudProjects: Project[] = result.projects.flatMap((item: unknown) => {
        if (typeof item !== "object" || item === null || Array.isArray(item)) return [];
        const row = item as Record<string, unknown>;
        if (
          typeof row.id !== "string" || typeof row.name !== "string" ||
          typeof row.prompt !== "string" || typeof row.html !== "string" ||
          typeof row.updated_at !== "string"
        ) return [];
        return [{
          id: row.id,
          name: row.name,
          prompt: row.prompt,
          html: row.html,
          updatedAt: row.updated_at,
        }];
      });

      const merged = new Map(localProjects.map((project) => [project.id, project]));
      const cloudById = new Map(cloudProjects.map((project) => [project.id, project]));
      for (const cloudProject of cloudProjects) {
        const localProject = merged.get(cloudProject.id);
        if (!localProject || cloudProject.updatedAt >= localProject.updatedAt) {
          merged.set(cloudProject.id, cloudProject);
        }
      }
      const nextProjects = Array.from(merged.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      setProjects(nextProjects);
      try { window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextProjects)); } catch { /* Keep cloud data in memory. */ }

      const uploads = nextProjects.filter((project) => {
        const cloudProject = cloudById.get(project.id);
        return !cloudProject || project.updatedAt > cloudProject.updatedAt;
      });
      const uploadResults = await Promise.all(uploads.map((project) => fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(project),
      })));
      if (uploadResults.some((item) => !item.ok)) {
        throw new Error(language === "ar" ? "تم تسجيل الدخول، لكن بعض المشاريع لم تُرفع." : "Signed in, but some projects could not be uploaded.");
      }
      setNotice(language === "ar" ? "تمت مزامنة مشاريعك مع السحابة." : "Your projects are synced to the cloud.");
    } finally {
      setCloudLoading(false);
    }
  }

  async function submitAuth(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (authBusy) return;
    setAuthBusy(true);
    setAuthMessage("");
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: authMode,
          email: authEmail,
          password: authPassword,
          displayName: authName,
        }),
      });
      const result: unknown = await response.json().catch(() => null);
      if (!response.ok) {
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
          ? result.error
          : (language === "ar" ? "تعذر إتمام العملية." : "Authentication failed.");
        throw new Error(message);
      }
      if (typeof result === "object" && result !== null && "requiresEmailConfirmation" in result && result.requiresEmailConfirmation === true) {
        setAuthMessage(language === "ar" ? "تحقق من بريدك الإلكتروني لتأكيد الحساب، ثم سجّل الدخول." : "Check your email to confirm your account, then sign in.");
        return;
      }
      if (typeof result !== "object" || result === null || !("user" in result) || typeof result.user !== "object" || result.user === null) {
        throw new Error(language === "ar" ? "استجابة الحساب غير صالحة." : "Invalid account response.");
      }
      setAccount(result.user as Account);
      await refreshAccountUsage();
      setAuthOpen(false);
      setAuthPassword("");
      await syncCloudProjects(projects);
    } catch (cause) {
      setAuthMessage(cause instanceof Error ? cause.message : (language === "ar" ? "حدث خطأ غير متوقع." : "An unexpected error occurred."));
    } finally {
      setAuthBusy(false);
    }
  }

  async function logout() {
    try {
      const response = await fetch("/api/auth", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ action: "logout" }),
      });
      if (!response.ok) throw new Error("LOGOUT_FAILED");
      setAccount(null);
      setAccountUsage(null);
      setNotice(language === "ar" ? "تم تسجيل الخروج. بقيت النسخة المحلية على هذا الجهاز." : "Signed out. Your local copy remains on this device.");
    } catch {
      setError(language === "ar" ? "تعذر تسجيل الخروج الآن." : "Could not sign out right now.");
    }
  }


  useEffect(() => {
    let active = true;
    async function restoreAccount() {
      try {
        const response = await fetch("/api/auth", { cache: "no-store" });
        if (!response.ok) return;
        const result: unknown = await response.json();
        if (typeof result !== "object" || result === null || !("user" in result) || !result.user) return;
        if (!active) return;
        setAccount(result.user as Account);
        await refreshAccountUsage();
        const saved = window.localStorage.getItem(STORAGE_KEY);
        let localProjects: Project[] = [];
        if (saved) {
          const parsed: unknown = JSON.parse(saved);
          if (Array.isArray(parsed)) {
            localProjects = parsed.filter((project): project is Project =>
              typeof project?.id === "string" && typeof project?.name === "string" &&
              typeof project?.prompt === "string" && typeof project?.html === "string" &&
              typeof project?.updatedAt === "string"
            );
          }
        }
        await syncCloudProjects(localProjects);
      } catch {
        if (active) setNotice(language === "ar" ? "تعذر الاتصال بالسحابة؛ يمكنك متابعة العمل محلياً." : "Cloud unavailable; you can continue working locally.");
      }
    }
    void restoreAccount();
    return () => { active = false; };
  }, []);

  function persistProjects(nextProjects: Project[]) {
    setProjects(nextProjects);
    try {
      window.localStorage.setItem(STORAGE_KEY, JSON.stringify(nextProjects));
    } catch {
      setError(language === "ar" ? "تعذّر حفظ المشروع محلياً. قد تكون مساحة التخزين ممتلئة." : "Could not save locally. Browser storage may be full.");
    }
    if (account) {
      void Promise.all(nextProjects.map((project) => fetch("/api/projects", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(project),
      }))).then((responses) => {
        if (responses.some((response) => !response.ok)) {
          setError(language === "ar" ? "حُفظت المشاريع محلياً، لكن تعذرت مزامنتها كلها." : "Projects were saved locally, but cloud sync was incomplete.");
        }
      }).catch(() => setError(language === "ar" ? "حُفظت المشاريع محلياً، وتعذرت المزامنة السحابية." : "Projects were saved locally; cloud sync failed."));
    }
  }

  function restoreAndroidSpec() {
    try {
      const savedSpec = window.localStorage.getItem(ANDROID_SPEC_KEY);
      if (!savedSpec) return;
      const parsedSpec: unknown = JSON.parse(savedSpec);
      if (isAndroidSpec(parsedSpec)) { setAndroidSpec(parsedSpec); setActiveAndroidScreen(0); }
      else window.localStorage.removeItem(ANDROID_SPEC_KEY);
    } catch {
      window.localStorage.removeItem(ANDROID_SPEC_KEY);
    }
  }

  async function createProject(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true);
    setError("");
    try {
      if (mode === "android") {
        const response = await fetch("/api/android/spec", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt }),
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : t.apiError;
          throw new Error(message);
        }
        if (typeof result !== "object" || result === null || !("spec" in result) || typeof result.spec !== "object" || result.spec === null) throw new Error(t.apiError);
        const generatedSpec = result.spec as AndroidSpec;
        setAndroidSpec(generatedSpec);
        setActiveAndroidScreen(0);
        try {
          window.localStorage.setItem(ANDROID_SPEC_KEY, JSON.stringify(generatedSpec));
        } catch {
          setError(language === "ar" ? "تم إنشاء المواصفات، لكن تعذّر حفظها على هذا الجهاز." : "The specification was created, but could not be saved on this device.");
        }
        setSelectedId(null);
        setPrompt("");
        return;
      }
      if (mode === "game") {
        const response = await fetch("/api/godot/spec", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ prompt }),
        });
        const result: unknown = await response.json();
        if (!response.ok) {
          const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : t.apiError;
          throw new Error(message);
        }
        if (typeof result !== "object" || result === null || !("spec" in result) || !isGodotSpec(result.spec)) throw new Error(t.apiError);
        setGodotSpec(result.spec);
        try { window.localStorage.setItem(GODOT_SPEC_KEY, JSON.stringify(result.spec)); } catch { setError(language === "ar" ? "تم إنشاء خطة اللعبة، لكن تعذّر حفظها على هذا الجهاز." : "The game plan was created, but could not be saved on this device."); }
        setGodotTheme(result.spec.theme);
        setGodotDifficulty(result.spec.difficulty);
        setAndroidSpec(null);
        setSelectedId(null);
        return;
      }
      setAndroidSpec(null);
      setGodotSpec(null);
      const response = await fetch("/api/generate", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ prompt }),
      });
      const result: unknown = await response.json();
      if (!response.ok) {
        const message =
          typeof result === "object" && result !== null && "error" in result && typeof result.error === "string"
            ? result.error
            : t.apiError;
        throw new Error(message);
      }
      if (typeof result !== "object" || result === null || !("html" in result) || typeof result.html !== "string") {
        throw new Error(t.apiError);
      }

      const title = prompt.trim().replace(/\s+/g, " ").slice(0, 44) || t.nameFallback;
      const project: Project = {
        id: crypto.randomUUID(),
        name: title,
        prompt: prompt.trim(),
        html: result.html,
        updatedAt: new Date().toISOString(),
      };
      persistProjects([project, ...projects]);
      setSelectedId(project.id);
      setPrompt("");
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.apiError);
    } finally {
      setBusy(false);
      if (account) void refreshAccountUsage();
    }
  }

  function exportBackup() {
    const file = new Blob([JSON.stringify({ version: 3, projects, androidSpec, godotSpec }, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nexora-projects-backup.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  function importBackup(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;
    if (file.size > 5_000_000) { setError(t.backupInvalid); return; }
    void file.text().then((raw) => {
      const parsed: unknown = JSON.parse(raw);
      if (typeof parsed !== "object" || parsed === null || Array.isArray(parsed)) throw new Error("INVALID_BACKUP");
      const data = parsed as Record<string, unknown>;
      if ((data.version !== 1 && data.version !== 2 && data.version !== 3) || !Array.isArray(data.projects) || data.projects.length > 100) throw new Error("INVALID_BACKUP");
      const importedAndroidSpec = (data.version === 2 || data.version === 3) && data.androidSpec !== null && data.androidSpec !== undefined
        ? data.androidSpec
        : null;
      const importedGodotSpec = data.version === 3 && data.godotSpec !== null && data.godotSpec !== undefined
        ? data.godotSpec
        : null;
      if (importedAndroidSpec !== null && !isAndroidSpec(importedAndroidSpec)) throw new Error("INVALID_BACKUP");
      if (importedGodotSpec !== null && !isGodotSpec(importedGodotSpec)) throw new Error("INVALID_BACKUP");
      const imported = data.projects.filter((project): project is Project => {
        if (typeof project !== "object" || project === null || Array.isArray(project)) return false;
        const item = project as Record<string, unknown>;
        return typeof item.id === "string" && typeof item.name === "string" &&
          typeof item.prompt === "string" && typeof item.html === "string" &&
          item.html.length > 0 && item.html.length <= 1_500_000 &&
          typeof item.updatedAt === "string";
      });
      if (imported.length !== data.projects.length) throw new Error("INVALID_BACKUP");
      const merged = new Map(imported.map((project) => [project.id, project]));
      for (const project of projects) merged.set(project.id, project);
      const nextProjects = Array.from(merged.values()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      persistProjects(nextProjects);
      setSelectedId(nextProjects[0]?.id ?? null);
      if (importedAndroidSpec) {
        setAndroidSpec(importedAndroidSpec);
        setActiveAndroidScreen(0);
        try { window.localStorage.setItem(ANDROID_SPEC_KEY, JSON.stringify(importedAndroidSpec)); } catch { /* Keep the imported spec in memory for this session. */ }
      }
      if (importedGodotSpec) {
        setGodotSpec(importedGodotSpec);
        setGodotTheme(importedGodotSpec.theme);
        setGodotDifficulty(importedGodotSpec.difficulty);
        try { window.localStorage.setItem(GODOT_SPEC_KEY, JSON.stringify(importedGodotSpec)); } catch { /* Keep the imported spec in memory for this session. */ }
      }
      setError("");
      setNotice(t.backupDone);
    }).catch(() => { setError(t.backupInvalid); setNotice(""); });
  }

  function deleteProject(projectId: string) {
    if (!window.confirm(t.confirmDelete)) return;
    const nextProjects = projects.filter((project) => project.id !== projectId);
    persistProjects(nextProjects);
    if (account) {
      void fetch("/api/projects?id=" + encodeURIComponent(projectId), { method: "DELETE" })
        .then((response) => { if (!response.ok) setError(language === "ar" ? "حُذف محلياً، لكن تعذر حذفه من السحابة." : "Deleted locally, but cloud deletion failed."); })
        .catch(() => setError(language === "ar" ? "حُذف محلياً، لكن تعذر حذفه من السحابة." : "Deleted locally, but cloud deletion failed."));
    }
    if (selectedId === projectId) setSelectedId(nextProjects[0]?.id ?? null);
  }

  function downloadProject(project: Project) {
    const file = new Blob([project.html], { type: "text/html;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = `${project.name.replace(/[^a-z0-9\u0600-\u06ff-]+/gi, "-").slice(0, 48) || "nexora-project"}.html`;
    link.click();
    URL.revokeObjectURL(url);
  }

  function downloadAndroidSpec() {
    if (!androidSpec) return;
    const file = new Blob([JSON.stringify(androidSpec, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nexora-android-spec.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function downloadGodotStarter() {
    if (!godotSpec || exportingGodot) return;
    setExportingGodot(true);
    setError("");
    try {
      const response = await fetch("/api/godot/project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spec: godotSpec }),
      });
      if (!response.ok) {
        const result: unknown = await response.json().catch(() => null);
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : t.apiError;
        throw new Error(message);
      }
      const archive = await response.blob();
      const url = URL.createObjectURL(archive);
      const link = document.createElement("a");
      link.href = url;
      link.download = "nexora-godot-game-project.zip";
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.apiError);
    } finally {
      setExportingGodot(false);
    }
  }

  function downloadGodotSpec() {
    if (!godotSpec) return;
    const file = new Blob([JSON.stringify(godotSpec, null, 2)], { type: "application/json;charset=utf-8" });
    const url = URL.createObjectURL(file);
    const link = document.createElement("a");
    link.href = url;
    link.download = "nexora-godot-game-spec.json";
    link.click();
    URL.revokeObjectURL(url);
  }

  async function downloadAndroidProject() {
    if (!androidSpec || exportingAndroid) return;
    setExportingAndroid(true);
    setError("");
    try {
      const response = await fetch("/api/android/project", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ spec: androidSpec }),
      });
      if (!response.ok) {
        const result: unknown = await response.json().catch(() => null);
        const message = typeof result === "object" && result !== null && "error" in result && typeof result.error === "string" ? result.error : t.apiError;
        throw new Error(message);
      }
      const archive = await response.blob();
      const url = URL.createObjectURL(archive);
      const link = document.createElement("a");
      link.href = url;
      link.download = "nexora-android-project.zip";
      link.click();
      URL.revokeObjectURL(url);
    } catch (cause) {
      setError(cause instanceof Error ? cause.message : t.apiError);
    } finally {
      setExportingAndroid(false);
    }
  }

  return (
    <main lang={language} dir={direction} className="min-h-screen">
      <div className="grid-glow pointer-events-none fixed inset-x-0 top-0 h-[470px] opacity-70" />
      <div className="relative mx-auto flex min-h-screen max-w-[1500px]">
        <aside className={`hidden w-[245px] shrink-0 border-line px-5 py-7 lg:flex lg:flex-col ${language === "ar" ? "border-l" : "border-r"}`}>
          <a href="#" className="flex items-center gap-3 px-2">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-violet text-lg font-black text-white shadow-[0_0_30px_rgba(146,116,255,.32)]">N</span>
            <span className="text-[17px] font-bold tracking-wide">NEXORA <span className="text-violet">AI</span></span>
          </a>
          <div className="mt-12 space-y-2">
            <div className="rounded-xl border border-violet/20 bg-violet/10 px-4 py-3 text-sm font-medium text-white">✳　{t.navWorkspace}</div>
            <div className="rounded-xl px-4 py-3 text-sm text-slate-400">▦　{t.navProjects} <span className="float-left rounded-full bg-white/5 px-2 py-0.5 text-xs">{projects.length}</span></div>
            <div className="rounded-xl px-4 py-3 text-sm text-slate-500">⚙　{t.navSettings}</div>
          </div>
          <div className="mt-auto rounded-2xl border border-line bg-panel/70 p-4">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold"><span className="h-2 w-2 rounded-full bg-mint" />{t.stagesTitle}</div>
            <p className="text-xs leading-6 text-slate-400">{t.stageOne}<br />{t.stageTwo}<br />{t.stageThree}</p>
            <div className="mt-4 border-t border-line pt-3 text-xs leading-5 text-amber-200/80">{t.laterTitle}<br /><span className="text-slate-500">{t.laterBody}</span></div>
          </div>
          <div className="mt-4 px-2 text-xs text-slate-600">NEXORA AI · Preview v0.1</div>
        </aside>

        <section className="min-w-0 flex-1">
          <header className="flex h-[76px] items-center justify-between border-b border-line px-5 sm:px-8">
            <div className="flex items-center gap-3 lg:hidden">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-violet font-bold">N</span>
              <span className="font-bold">NEXORA <span className="text-violet">AI</span></span>
            </div>
            <div className="hidden text-sm text-slate-500 lg:block">{t.navWorkspace} <span className="mx-2 text-slate-700">/</span> <span className="text-slate-200">{t.available}</span></div>
            <div className="ms-auto flex items-center gap-3">
              <span className="hidden rounded-full border border-line px-3 py-1.5 text-xs text-slate-400 sm:inline">{account ? (cloudLoading ? (language === "ar" ? "جارٍ المزامنة..." : "Syncing...") : (language === "ar" ? "حساب سحابي" : "Cloud account")) : t.savedLocally}</span>
              {account ? (
                <>
                  <span className="hidden max-w-[150px] truncate text-xs text-slate-400 md:inline">{account.email}</span>
                  {accountUsage && <span title={new Date(accountUsage.resetAt).toLocaleString()} className="hidden max-w-[190px] truncate rounded-full border border-violet/20 bg-violet/10 px-3 py-1.5 text-[11px] text-violet lg:inline">{language === "ar" ? `متبقي ${accountUsage.remaining} من ${accountUsage.limit} طلب AI` : `${accountUsage.remaining} of ${accountUsage.limit} AI requests left`}</span>}
                  <button onClick={logout} className="rounded-lg border border-line px-3 py-2 text-xs text-slate-300 transition hover:border-red-400/50">{language === "ar" ? "خروج" : "Sign out"}</button>
                </>
              ) : (
                <button onClick={() => { setAuthMode("login"); setAuthOpen(true); setAuthMessage(""); }} className="rounded-lg border border-violet/40 bg-violet/10 px-3 py-2 text-xs text-violet transition hover:bg-violet/20">{language === "ar" ? "تسجيل الدخول" : "Sign in"}</button>
              )}
              <button onClick={() => setLanguage(language === "ar" ? "en" : "ar")} className="rounded-lg border border-line px-3 py-2 text-xs text-slate-300 transition hover:border-violet/60 hover:text-white">{t.language}</button>
              <div className="flex h-9 w-9 items-center justify-center rounded-full border border-line bg-panel text-sm text-violet">{account ? account.email.slice(0, 1).toUpperCase() : "N"}</div>
            </div>
          </header>


          {authOpen && (
            <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-sm" role="dialog" aria-modal="true" aria-labelledby="nexora-auth-title">
              <div className="w-full max-w-md rounded-2xl border border-line bg-[#11141d] p-6 shadow-2xl">
                <div className="mb-5 flex items-center justify-between">
                  <h2 id="nexora-auth-title" className="text-lg font-bold text-white">{authMode === "login" ? (language === "ar" ? "تسجيل الدخول إلى NEXORA" : "Sign in to NEXORA") : (language === "ar" ? "إنشاء حساب جديد" : "Create your account")}</h2>
                  <button type="button" onClick={() => setAuthOpen(false)} aria-label={language === "ar" ? "إغلاق" : "Close"} className="rounded-lg border border-line px-3 py-1 text-slate-400 hover:text-white">×</button>
                </div>
                <form onSubmit={submitAuth} className="space-y-4">
                  {authMode === "register" && (
                    <label className="block text-xs text-slate-400">{language === "ar" ? "الاسم (اختياري)" : "Name (optional)"}
                      <input value={authName} onChange={(event) => setAuthName(event.target.value)} maxLength={60} autoComplete="name" className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-violet/60" />
                    </label>
                  )}
                  <label className="block text-xs text-slate-400">{language === "ar" ? "البريد الإلكتروني" : "Email"}
                    <input type="email" required value={authEmail} onChange={(event) => setAuthEmail(event.target.value)} autoComplete="email" className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-violet/60" />
                  </label>
                  <label className="block text-xs text-slate-400">{language === "ar" ? "كلمة المرور (8 أحرف على الأقل)" : "Password (at least 8 characters)"}
                    <input type="password" required minLength={8} maxLength={128} value={authPassword} onChange={(event) => setAuthPassword(event.target.value)} autoComplete={authMode === "login" ? "current-password" : "new-password"} className="mt-2 w-full rounded-xl border border-line bg-black/20 px-4 py-3 text-sm text-white outline-none focus:border-violet/60" />
                  </label>
                  {authMessage && <p role="alert" className="rounded-lg border border-amber-400/20 bg-amber-400/5 p-3 text-xs leading-5 text-amber-200">{authMessage}</p>}
                  <button disabled={authBusy} className="w-full rounded-xl bg-violet px-4 py-3 text-sm font-semibold text-white disabled:opacity-50">{authBusy ? (language === "ar" ? "يرجى الانتظار..." : "Please wait...") : (authMode === "login" ? (language === "ar" ? "دخول" : "Sign in") : (language === "ar" ? "إنشاء الحساب" : "Create account"))}</button>
                </form>
                <button type="button" onClick={() => { setAuthMode(authMode === "login" ? "register" : "login"); setAuthMessage(""); }} className="mt-4 w-full text-center text-xs text-violet hover:text-white">{authMode === "login" ? (language === "ar" ? "ليس لديك حساب؟ أنشئ حساباً" : "New here? Create an account") : (language === "ar" ? "لديك حساب بالفعل؟ سجّل الدخول" : "Already have an account? Sign in")}</button>
              </div>
            </div>
          )}

          <div className="grid min-h-[calc(100vh-77px)] xl:grid-cols-[minmax(0,1.05fr)_minmax(380px,.95fr)]">
            <div className="px-5 py-10 sm:px-8 lg:px-12 lg:py-14">
              <div className="mx-auto max-w-[690px]">
                <div className="mb-6 inline-flex items-center gap-2 rounded-full border border-violet/20 bg-violet/[0.08] px-3 py-1.5 text-[11px] font-semibold tracking-[.13em] text-violet"><span className="h-1.5 w-1.5 rounded-full bg-mint" />{t.available}</div>
                <h1 className="text-[38px] font-bold leading-[1.25] tracking-[-.04em] sm:text-[52px]">
                  {t.headingOne}<br /><span className="bg-gradient-to-l from-[#c2b5ff] via-violet to-[#63ddc0] bg-clip-text text-transparent">{t.headingTwo}</span>
                </h1>
                <p className="mt-5 max-w-lg text-sm leading-7 text-slate-400">{t.intro}</p>

                <div className="mt-9 mb-3 inline-flex rounded-xl border border-line bg-panel p-1">
                  <button type="button" onClick={() => { setMode("web"); setAndroidSpec(null); }} className={`rounded-lg px-4 py-2 text-xs font-medium transition ${mode === "web" ? "bg-violet text-white" : "text-slate-400 hover:text-white"}`}>{t.webMode}</button>
                  <button type="button" onClick={() => { setMode("android"); setSelectedId(null); restoreAndroidSpec(); }} className={`rounded-lg px-4 py-2 text-xs font-medium transition ${mode === "android" ? "bg-violet text-white" : "text-slate-400 hover:text-white"}`}>{t.androidMode}</button>
                  <button type="button" onClick={() => { setMode("game"); setAndroidSpec(null); setSelectedId(null); }} className={`rounded-lg px-4 py-2 text-xs font-medium transition ${mode === "game" ? "bg-violet text-white" : "text-slate-400 hover:text-white"}`}>{t.gameMode}</button>
                </div>
                <form onSubmit={createProject} className="overflow-hidden rounded-2xl border border-line bg-panel/90 shadow-[0_22px_80px_rgba(0,0,0,.24)] focus-within:border-violet/50">
                  <label htmlFor="idea" className="block px-5 pt-5 text-sm font-semibold">{t.promptLabel}</label>
                  <textarea id="idea" value={prompt} onChange={(event) => setPrompt(event.target.value)} maxLength={4000} required minLength={8} rows={5} placeholder={t.placeholder} className="w-full resize-y bg-transparent px-5 py-4 text-sm leading-7 text-slate-200 outline-none placeholder:text-slate-600" />
                  <div className="flex flex-col gap-3 border-t border-line px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
                    <span className="text-xs text-slate-500">{t.promptHint} <span className="ms-2 text-slate-700">{prompt.length}/4000</span></span>
                    <button disabled={busy || prompt.trim().length < 8} className="inline-flex items-center justify-center gap-2 rounded-xl bg-violet px-5 py-3 text-sm font-semibold text-white transition hover:bg-[#a18aff] disabled:cursor-not-allowed disabled:opacity-50">
                      {busy ? <><span className="h-4 w-4 animate-spin rounded-full border-2 border-white/30 border-t-white" />{mode === "android" ? t.androidGenerating : mode === "game" ? t.gameGenerating : t.generating}</> : <>{mode === "android" ? t.androidMode : mode === "game" ? t.gameMode : t.create}<span aria-hidden="true">↗</span></>}
                    </button>
                  </div>
                  {error && <p role="alert" className="border-t border-red-500/20 bg-red-500/5 px-5 py-3 text-sm text-red-300">{error}</p>}
                </form>

                <div className="mt-10">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h2 className="text-sm font-semibold">{t.projectCount} <span className="ms-1 text-slate-500">({projects.length})</span></h2>
                    <div className="flex flex-wrap gap-2">
                      <input id="nexora-backup-file" type="file" accept="application/json,.json" className="hidden" onChange={importBackup} />
                      <button type="button" onClick={() => document.getElementById("nexora-backup-file")?.click()} className="rounded-lg border border-line px-3 py-2 text-xs text-slate-300 hover:border-violet/50">{t.importBackup}</button>
                      <button type="button" onClick={exportBackup} disabled={projects.length === 0 && !androidSpec && !godotSpec} className="rounded-lg border border-line px-3 py-2 text-xs text-slate-300 hover:border-violet/50 disabled:opacity-40">{t.exportBackup}</button>
                      {projects.length > 0 && <button onClick={() => { setSelectedId(null); document.getElementById("idea")?.focus(); }} className="text-xs text-violet hover:text-white">+ {t.newProject}</button>}
                    </div>
                  </div>
                  {notice && <p role="status" className="mb-3 text-xs text-emerald-300">{notice}</p>}
                  {projects.length === 0 ? (
                    <div className="rounded-2xl border border-dashed border-line px-5 py-8 text-center">
                      <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-xl bg-white/[0.04] text-lg text-violet">✳</div>
                      <p className="text-sm font-medium text-slate-300">{t.emptyTitle}</p>
                      <p className="mt-2 text-xs text-slate-500">{t.emptyDescription}</p>
                    </div>
                  ) : (
                    <div className="space-y-2">
                      {projects.map((project) => (
                        <div key={project.id} className={`flex items-center gap-3 rounded-xl border p-3 transition ${selectedId === project.id ? "border-violet/30 bg-violet/[0.07]" : "border-line bg-panel/50"}`}>
                          <button onClick={() => setSelectedId(project.id)} className="min-w-0 flex-1 text-start">
                            <span className="block truncate text-sm font-medium">{project.name}</span>
                            <span className="mt-1 block text-xs text-slate-500">{new Date(project.updatedAt).toLocaleDateString(language === "ar" ? "ar" : "en")}</span>
                          </button>
                          <button onClick={() => downloadProject(project)} className="rounded-lg border border-line px-3 py-2 text-xs text-slate-300 hover:border-violet/50">{t.download}</button>
                          <button onClick={() => deleteProject(project.id)} aria-label={`${t.deleteProject}: ${project.name}`} className="rounded-lg border border-red-500/20 px-3 py-2 text-xs text-red-300 transition hover:border-red-400/50 hover:bg-red-500/10">{t.deleteProject}</button>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
                <div className="mt-8 rounded-xl border border-line/80 bg-white/[0.02] p-4 text-xs leading-6 text-slate-500 lg:hidden"><span className="font-semibold text-amber-200/80">{t.laterTitle} · </span>{t.laterBody}</div>
              </div>
            </div>

            <div className="border-t border-line bg-[#0b0d14]/70 p-5 sm:p-8 xl:border-t-0 xl:border-s xl:p-8">
              <div className="mx-auto max-w-[680px] xl:sticky xl:top-8">
                <div className="mb-4 flex items-center justify-between">
                  <div>
                    <h2 className="text-sm font-semibold">{t.previewTitle}</h2>
                    <p className="mt-1 text-xs text-slate-500">{mode === "android" ? t.androidPreviewNote : mode === "game" ? t.gamePreviewNote : t.previewNote}</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2">
{mode === "game" && <>
                    <label className="sr-only" htmlFor="godot-theme">{t.gameTheme}</label>
                    <select id="godot-theme" value={godotTheme} onChange={(event) => { const value = event.target.value as GodotSpec["theme"]; setGodotTheme(value); if (godotSpec) { const next = { ...godotSpec, theme: value }; setGodotSpec(next); try { window.localStorage.setItem(GODOT_SPEC_KEY, JSON.stringify(next)); } catch { setError(t.backupInvalid); } } }} className="rounded-lg border border-line bg-[#11141d] px-2 py-2 text-xs text-slate-300"><option value="neon">{t.themeNeon}</option><option value="forest">{t.themeForest}</option><option value="sunset">{t.themeSunset}</option></select>
                    <label className="sr-only" htmlFor="godot-difficulty">{t.gameDifficulty}</label>
                    <select id="godot-difficulty" value={godotDifficulty} onChange={(event) => { const value = event.target.value as GodotSpec["difficulty"]; setGodotDifficulty(value); if (godotSpec) { const next = { ...godotSpec, difficulty: value }; setGodotSpec(next); try { window.localStorage.setItem(GODOT_SPEC_KEY, JSON.stringify(next)); } catch { setError(t.backupInvalid); } } }} className="rounded-lg border border-line bg-[#11141d] px-2 py-2 text-xs text-slate-300"><option value="easy">{t.difficultyEasy}</option><option value="normal">{t.difficultyNormal}</option><option value="hard">{t.difficultyHard}</option></select>
                    <button type="button" onClick={downloadGodotStarter} disabled={exportingGodot || !godotSpec} className="rounded-lg border border-violet/40 bg-violet/10 px-3 py-2 text-xs text-violet transition hover:bg-violet/20 disabled:opacity-50">{exportingGodot ? t.exportingGodot : t.downloadGameProject}</button>
                    <button type="button" onClick={downloadGodotSpec} disabled={!godotSpec} className="rounded-lg border border-line px-3 py-2 text-xs text-slate-300 disabled:opacity-40">{t.downloadGameSpec}</button>
                  </>}
                  </div>
                  {mode === "game" && godotSpec && <div className="mt-3 rounded-xl border border-line bg-white/[0.02] p-3 text-xs leading-6 text-slate-500">
                    <p>{t.gameApkGuideBody}</p>
                    <a href="https://github.com/iayade3030-create/ai-app-factory/actions/workflows/godot-android-apk.yml" target="_blank" rel="noreferrer" className="mt-2 inline-flex rounded-lg border border-violet/40 px-3 py-2 font-medium text-violet transition hover:bg-violet/10">{t.godotApkGuideOpen} ↗</a>
                  </div>}
                  {selectedProject && <button onClick={() => downloadProject(selectedProject)} className="rounded-lg border border-line px-3 py-2 text-xs text-slate-300 transition hover:border-violet/50">{t.download}</button>}
                  {androidSpec && <div className="flex flex-wrap gap-2"><button onClick={downloadAndroidSpec} className="rounded-lg border border-line px-3 py-2 text-xs text-slate-300 transition hover:border-violet/50">{t.downloadAndroidSpec}</button><button onClick={downloadAndroidProject} disabled={exportingAndroid} className="rounded-lg border border-violet/40 bg-violet/10 px-3 py-2 text-xs text-violet transition hover:bg-violet/20 disabled:opacity-50">{exportingAndroid ? t.exportingAndroid : t.downloadAndroid}</button></div>}
                </div>
                <div className="overflow-hidden rounded-2xl border border-line bg-[#11141d] shadow-[0_24px_70px_rgba(0,0,0,.25)]">
                  <div className="flex h-11 items-center gap-2 border-b border-line px-4">
                    <span className="h-2.5 w-2.5 rounded-full bg-[#ff6c63]" /><span className="h-2.5 w-2.5 rounded-full bg-[#f7c75e]" /><span className="h-2.5 w-2.5 rounded-full bg-[#51d48b]" />
                    <div className="mx-auto max-w-[55%] truncate rounded-md bg-black/20 px-8 py-1 text-[10px] text-slate-600">{selectedProject?.name ?? androidSpec?.appName ?? (mode === "game" ? godotSpec?.gameName : null) ?? "preview.nexora.ai"}</div>
                  </div>
                  {selectedProject ? (
                    <iframe title={t.previewTitle} sandbox="allow-scripts" srcDoc={selectedProject.html} className="h-[520px] w-full border-0 sm:h-[620px]" />
                  ) : androidSpec ? (
                    <div className="h-[520px] space-y-5 overflow-y-auto p-4 sm:h-[620px] sm:p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <p className="truncate text-lg font-bold text-white">{androidSpec.appName}</p>
                          <p className="mt-1 break-all text-[11px] text-slate-500">{t.packageIdLabel}: {androidSpec.packageId}</p>
                        </div>
                        <span className="shrink-0 rounded-full border border-line px-2.5 py-1 text-[10px] text-slate-400">{androidSpec.language.toUpperCase()}</span>
                      </div>
                      <div className="flex items-center justify-between text-xs text-slate-400">
                        <h3 className="font-semibold text-slate-200">{t.phonePreview}</h3>
                        <span className="flex items-center gap-2"><span className="h-3 w-3 rounded-full border border-white/20" style={{ backgroundColor: androidSpec.primaryColor }} />{androidSpec.primaryColor}</span>
                      </div>
                      <div className="mx-auto w-full max-w-[310px] rounded-[2.2rem] border-[5px] border-[#343746] bg-[#05060a] p-2 shadow-[0_18px_55px_rgba(0,0,0,.45)]">
                        <div className="mx-auto mb-3 h-1.5 w-16 rounded-full bg-[#343746]" />
                        <div className="min-h-[390px] overflow-hidden rounded-[1.45rem] bg-[#10131d] p-4" dir={androidSpec.language === "ar" ? "rtl" : "ltr"}>
                          <div className="mb-5 border-b border-white/10 pb-3">
                            <p className="text-base font-bold text-white">{androidSpec.appName}</p>
                            <p className="mt-1 text-[10px] text-slate-500">{androidSpec.screens[Math.min(activeAndroidScreen, androidSpec.screens.length - 1)]?.title}</p>
                          </div>
                          <div className="space-y-3">
                            {androidSpec.screens[Math.min(activeAndroidScreen, androidSpec.screens.length - 1)]?.components.map((component, index) => (
                              <div key={`${activeAndroidScreen}-${index}`}>
                                {component.type === "text" && <p className="py-1 text-sm leading-6 text-slate-200">{component.label}</p>}
                                {component.type === "button" && <div className="rounded-xl px-4 py-3 text-center text-xs font-semibold text-white shadow-lg" style={{ backgroundColor: androidSpec.primaryColor }}>{component.label}</div>}
                                {component.type === "input" && <div className="rounded-xl border border-white/15 bg-white/[0.04] px-3 py-3 text-xs text-slate-500">{component.label}</div>}
                                {component.type === "card" && <div className="rounded-xl border border-white/10 bg-white/[0.06] p-4 text-sm text-slate-200">{component.label}</div>}
                                {component.type === "list" && <div className="flex items-center gap-2 rounded-lg bg-white/[0.03] px-3 py-2 text-xs text-slate-200"><span style={{ color: androidSpec.primaryColor }}>•</span>{component.label}</div>}
                                {component.type === "toggle" && <div className="flex items-center justify-between rounded-lg bg-white/[0.03] px-3 py-3 text-xs text-slate-200"><span>{component.label}</span><span className="h-4 w-7 rounded-full bg-white/20 p-0.5"><span className="block h-3 w-3 rounded-full" style={{ backgroundColor: androidSpec.primaryColor }} /></span></div>}
                              </div>
                            ))}
                            {androidSpec.screens[Math.min(activeAndroidScreen, androidSpec.screens.length - 1)]?.components.length === 0 && <p className="py-10 text-center text-xs text-slate-500">{language === "ar" ? "هذه الشاشة فارغة حالياً" : "This screen is currently empty"}</p>}
                          </div>
                        </div>
                        <div className="mx-auto mt-3 h-1 w-20 rounded-full bg-[#343746]" />
                      </div>
                      <div className="rounded-xl border border-line bg-white/[0.02] p-3">
                        <p className="mb-2 text-[11px] font-semibold text-slate-400">{t.screenNavigation}</p>
                        <div className="flex flex-wrap gap-2">
                          {androidSpec.screens.map((screen, index) => (
                            <button key={screen.id} type="button" onClick={() => setActiveAndroidScreen(index)} aria-pressed={activeAndroidScreen === index} className={`rounded-lg border px-3 py-2 text-xs transition ${activeAndroidScreen === index ? "border-violet/50 bg-violet/15 text-white" : "border-line text-slate-400 hover:text-white"}`}>{screen.title}</button>
                          ))}
                        </div>
                      </div>
                      <div className="rounded-xl border border-violet/20 bg-violet/[0.06] p-4">
                        <h3 className="text-sm font-semibold text-slate-200">{t.apkGuideTitle}</h3>
                        <p className="mt-2 text-xs leading-6 text-slate-400">{t.apkGuideBody}</p>
                        <a href="https://github.com/iayade3030-create/ai-app-factory/actions/workflows/android-apk.yml" target="_blank" rel="noreferrer" className="mt-3 inline-flex rounded-lg border border-violet/40 px-3 py-2 text-xs font-medium text-violet transition hover:bg-violet/10">{t.apkGuideOpen} ↗</a>
                      </div>
                    </div>
                  ) : mode === "game" && godotSpec ? (
                    <div className="h-[520px] space-y-5 overflow-y-auto p-5 sm:h-[620px]">
                      <div className="rounded-2xl border border-violet/20 bg-violet/[0.06] p-5">
                        <p className="text-xs font-semibold uppercase tracking-wider text-violet">{t.gameSpecTitle}</p>
                        <h3 className="mt-2 text-xl font-bold text-white">{godotSpec.gameName}</h3>
                        <p className="mt-2 text-sm leading-6 text-slate-300">{godotSpec.summary}</p>
                      </div>
                      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                        <div className="rounded-xl border border-line bg-white/[0.03] p-3"><p className="text-[11px] text-slate-500">{t.platformCountLabel}</p><p className="mt-1 text-xl font-bold text-white">{godotSpec.platformCount}</p></div>
                        <div className="rounded-xl border border-line bg-white/[0.03] p-3"><p className="text-[11px] text-slate-500">{t.coinCountLabel}</p><p className="mt-1 text-xl font-bold text-white">{godotSpec.coinCount}</p></div>
                        <div className="rounded-xl border border-line bg-white/[0.03] p-3"><p className="text-[11px] text-slate-500">{t.hazardCountLabel}</p><p className="mt-1 text-xl font-bold text-white">{godotSpec.hazardCount}</p></div>
                        <div className="rounded-xl border border-line bg-white/[0.03] p-3"><p className="text-[11px] text-slate-500">{t.levelLengthLabel}</p><p className="mt-1 text-xl font-bold text-white">{godotSpec.levelLength}</p></div>
                      </div>
                      <div className="rounded-xl border border-line p-4">
                        <p className="text-xs text-slate-400">{t.gameTheme}: <span className="text-slate-200">{godotSpec.theme}</span></p>
                        <p className="mt-1 text-xs text-slate-400">{t.gameDifficulty}: <span className="text-slate-200">{godotSpec.difficulty}</span></p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex h-[420px] flex-col items-center justify-center px-8 text-center sm:h-[520px]">
                      <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-violet/20 bg-violet/[0.08] text-2xl text-violet">⌘</div>
                      <p className="text-sm text-slate-400">{t.noPreview}</p>
                      <div className="mt-6 h-1 w-20 overflow-hidden rounded-full bg-line"><div className="h-full w-1/2 rounded-full bg-violet/70" /></div>
                    </div>
                  )}
                </div>
              </div>
            </div>
          </div>
        </section>
      </div>
    </main>
  );
}
