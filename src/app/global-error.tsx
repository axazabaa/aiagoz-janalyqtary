"use client";

/** Последний рубеж: не загрузилась даже общая часть сайта. Стили и шрифты здесь свои. */
export default function GlobalError({ retry }: { error: unknown; retry: () => void }) {
  return (
    <html lang="kk">
      <body style={{ margin: 0, minHeight: "100vh", display: "grid", placeItems: "center", padding: 24, fontFamily: "system-ui, sans-serif", color: "#1a1a1a", background: "#e6f2f8", textAlign: "center" }}>
        <title>Аягөз жаңалықтары</title>
        <div>
          <h1 style={{ margin: 0, fontSize: 32 }}>Сайт уақытша ашылмай тұр</h1>
          <p style={{ fontSize: 18 }}>Бір минуттан кейін қайталап көріңіз.</p>
          <p lang="ru" style={{ fontSize: 18 }}>Сайт временно не открывается. Попробуйте через минуту.</p>
          <button type="button" onClick={() => retry()} style={{ minHeight: 44, padding: "8px 20px", border: 0, borderRadius: 6, background: "#db121a", color: "#fff", font: "inherit", fontWeight: 700, cursor: "pointer" }}>
            Қайталау / Повторить
          </button>
        </div>
      </body>
    </html>
  );
}
