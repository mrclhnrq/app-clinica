import type { AxiosAdapter, AxiosInstance, AxiosResponse, InternalAxiosRequestConfig } from "axios";
import { AxiosError } from "axios";
import { api, ordemServicoApi } from "@/services/api";

// Simula o back-end trocando o "adapter" do axios: a requisição passa pelos
// interceptors reais (token JWT, tratamento de 401) e só a resposta é falsa.

export type Rota = {
  method?: string;
  url: string | RegExp;
  status?: number;
  data?: unknown;
  // resposta calculada a partir da requisição (para conferir corpo/params)
  reply?: (config: InternalAxiosRequestConfig) => { status?: number; data?: unknown };
};

export type Chamada = { method: string; url: string; params?: unknown; data?: unknown; headers: Record<string, unknown> };

function corresponde(rota: Rota, method: string, url: string) {
  if (rota.method && rota.method.toUpperCase() !== method) return false;
  return typeof rota.url === "string" ? rota.url === url : rota.url.test(url);
}

function lerHeaders(config: InternalAxiosRequestConfig): Record<string, unknown> {
  const h = config.headers as unknown as { toJSON?: () => Record<string, unknown> };
  return typeof h?.toJSON === "function" ? h.toJSON() : { ...(config.headers as object) };
}

function instalar(cliente: AxiosInstance, rotas: Rota[], chamadas: Chamada[]) {
  const original = cliente.defaults.adapter;
  const adapter: AxiosAdapter = async (config) => {
    const method = (config.method ?? "get").toUpperCase();
    const url = config.url ?? "";
    let corpo: unknown = config.data;
    if (typeof corpo === "string") {
      try { corpo = JSON.parse(corpo); } catch { /* mantém texto */ }
    }
    chamadas.push({ method, url, params: config.params, data: corpo, headers: lerHeaders(config) });

    const rota = rotas.find((r) => corresponde(r, method, url));
    const resposta = rota?.reply ? rota.reply(config) : rota ?? { status: 404, data: { message: `Rota não simulada: ${method} ${url}` } };
    const status = resposta.status ?? 200;
    const response: AxiosResponse = { data: resposta.data, status, statusText: String(status), headers: {}, config };
    if (status >= 400) {
      throw new AxiosError(`HTTP ${status}`, String(status), config, undefined, response);
    }
    return response;
  };
  cliente.defaults.adapter = adapter;
  return () => { cliente.defaults.adapter = original; };
}

/** Simula a API principal (8080) e o microsserviço de OS com as rotas informadas. */
export function mockApi(rotas: Rota[], rotasOrdens: Rota[] = []) {
  const chamadas: Chamada[] = [];
  const restaurarApi = instalar(api, rotas, chamadas);
  const restaurarOrdens = instalar(ordemServicoApi, rotasOrdens, chamadas);
  return {
    chamadas,
    restaurar: () => { restaurarApi(); restaurarOrdens(); },
  };
}

/** Simula queda de rede (sem resposta do servidor). */
export function mockSemConexao(cliente: AxiosInstance = api) {
  const original = cliente.defaults.adapter;
  cliente.defaults.adapter = async (config) => {
    throw new AxiosError("Network Error", "ERR_NETWORK", config);
  };
  return () => { cliente.defaults.adapter = original; };
}
