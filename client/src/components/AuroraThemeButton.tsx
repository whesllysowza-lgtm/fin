import { Moon, Sun } from "lucide-react";
import { useTheme } from "@/contexts/ThemeContext";

export default function AuroraThemeButton() {
  const { theme, toggleTheme } = useTheme();
  return <button type="button" className="aurora-theme-toggle" onClick={toggleTheme} aria-label={theme === "dark" ? "Ativar tema claro" : "Ativar tema escuro"} title={theme === "dark" ? "Tema claro" : "Tema escuro"}>{theme === "dark" ? <Sun size={18} /> : <Moon size={18} />}</button>;
}
