import { ReactElement } from "react";
import { render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ToastProvider } from "@/components/ToastProvider";
import { AuthProvider } from "@/context/AuthContext";

/** Renderiza com os mesmos provedores do app (área segura e toasts). */
export async function renderComProvedores(ui: ReactElement, { comAuth = false } = {}) {
  const conteudo = comAuth ? <AuthProvider>{ui}</AuthProvider> : ui;
  // "await" funciona tanto na Testing Library síncrona (v12/v13) quanto na assíncrona (v14)
  return await render(
    <SafeAreaProvider>
      <ToastProvider>{conteudo}</ToastProvider>
    </SafeAreaProvider>
  );
}
