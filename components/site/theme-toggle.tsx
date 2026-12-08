"use client";

import { useEffect, useState } from "react";
import styles from "./chrome.module.css";

export function ThemeToggle() {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const saved = window.localStorage.getItem("choneise-theme");
    const current = saved === "light" ? "light" : "dark";
    document.documentElement.dataset.theme = current;
    setTheme(current);
  }, []);

  function toggleTheme() {
    const next = theme === "dark" ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    window.localStorage.setItem("choneise-theme", next);
    setTheme(next);
  }

  return (
    <button
      aria-label={`Switch to ${theme === "dark" ? "light" : "dark"} theme`}
      className={styles.themeToggle}
      onClick={toggleTheme}
      type="button"
    >
      <span aria-hidden="true">{theme === "dark" ? "☼" : "◐"}</span>
      <span className={styles.themeLabel}>{theme === "dark" ? "Dark" : "Light"}</span>
    </button>
  );
}
