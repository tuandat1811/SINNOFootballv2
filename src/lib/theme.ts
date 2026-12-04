export type ThemePref = "system" | "light" | "dark";
export const THEME_KEY = "theme";
export const THEME_COLORS = { light: "#ffffff", dark: "#171c2b" } as const;

/**
 * Chạy inline trong <head> trước khi trang hiển thị (tránh chớp trắng).
 * Đọc lựa chọn trong localStorage, áp class .dark lên <html>, cập nhật màu thanh trạng thái,
 * và theo dõi khi máy đổi sáng/tối (nếu đang để "Theo máy").
 */
export const themeInitScript = `(function(){try{
var K="${THEME_KEY}",C=${JSON.stringify(THEME_COLORS)},m=matchMedia("(prefers-color-scheme: dark)");
function a(){var t=localStorage.getItem(K)||"system";var d=t==="dark"||(t==="system"&&m.matches);
var r=document.documentElement;r.classList.toggle("dark",d);r.style.colorScheme=d?"dark":"light";
var meta=document.querySelector('meta[name="theme-color"]');if(meta)meta.setAttribute("content",d?C.dark:C.light);}
a();window.__applyTheme=a;m.addEventListener("change",a);
}catch(e){}})();`;
