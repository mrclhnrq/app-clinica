import { ReactElement } from "react";
import { render } from "@testing-library/react-native";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { ToastProvider } from "@/components/ToastProvider";
import { AuthProvider } from "@/context/AuthContext";
import { ClientesProvider } from "@/context/ClientesContext";
import { CombosProvider } from "@/context/CombosContext";
import { ProdutosProvider } from "@/context/ProdutosContext";
import { ServicosProvider } from "@/context/ServicosContext";

export type UsuarioSessao = { userId: number; nome: string; email: string; role: string; fotoPerfil: string | null };

export const usuarioPadrao: UsuarioSessao = {
  userId: 7, nome: "Fernanda Lima", email: "fernanda@clinica.com", role: "ADMIN", fotoPerfil: null,
};

/** localStorage em memória (o AuthProvider restaura a sessão a partir dele, como na web). */
export function instalarStorage(inicial: Record<string, string> = {}) {
  const dados = new Map(Object.entries(inicial));
  const storage = {
    getItem: (k: string) => (dados.has(k) ? dados.get(k)! : null),
    setItem: (k: string, v: string) => { dados.set(k, String(v)); },
    removeItem: (k: string) => { dados.delete(k); },
    clear: () => dados.clear(),
    key: (i: number) => Array.from(dados.keys())[i] ?? null,
    get length() { return dados.size; },
  };
  const g = globalThis as unknown as { window?: { localStorage?: unknown } };
  g.window ??= globalThis as never;
  Object.defineProperty(g.window, "localStorage", { value: storage, configurable: true, writable: true });
  return dados;
}

export function removerStorage() {
  const g = globalThis as unknown as { window?: Record<string, unknown> };
  if (g.window) delete g.window.localStorage;
}

/** Deixa uma sessão salva para o AuthProvider restaurar (usuário logado). */
export function sessaoLogada(usuario: Partial<UsuarioSessao> = {}) {
  return instalarStorage({ token: "token-de-teste", auth_user: JSON.stringify({ ...usuarioPadrao, ...usuario }) });
}

type Opcoes = { cadastros?: boolean; auth?: boolean };

/** Renderiza uma tela com os provedores do app (área segura, toast, sessão e cadastros). */
export async function renderTela(ui: ReactElement, { cadastros = true, auth = true }: Opcoes = {}) {
  let conteudo = ui;
  if (cadastros) {
    conteudo = (
      <ServicosProvider>
        <ProdutosProvider>
          <CombosProvider>
            <ClientesProvider>{conteudo}</ClientesProvider>
          </CombosProvider>
        </ProdutosProvider>
      </ServicosProvider>
    );
  }
  if (auth) conteudo = <AuthProvider>{conteudo}</AuthProvider>;
  return await render(
    <SafeAreaProvider>
      <ToastProvider>{conteudo}</ToastProvider>
    </SafeAreaProvider>
  );
}
