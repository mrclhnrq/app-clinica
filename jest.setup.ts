// Configuração global dos testes (Jest + React Native Testing Library).

// Os matchers da Testing Library (toBeOnTheScreen, toBeDisabled, toHaveDisplayValue...)
// são registrados automaticamente ao importar "@testing-library/react-native" (v14).

// expo-router: navegação vira mocks e useFocusEffect roda como um useEffect comum
jest.mock("expo-router", () => {
  const React = require("react");
  const router = {
    push: jest.fn(),
    replace: jest.fn(),
    back: jest.fn(),
    navigate: jest.fn(),
    canGoBack: jest.fn(() => true),
    dismissAll: jest.fn(),
    dismiss: jest.fn(),
    setParams: jest.fn(),
  };
  return {
    router,
    useRouter: () => router,
    useFocusEffect: (efeito: () => void | (() => void)) => React.useEffect(efeito, [efeito]),
    useLocalSearchParams: jest.fn(() => ({})),
    Link: ({ children }: { children: unknown }) => children,
    Slot: () => null,
    Stack: Object.assign(() => null, { Screen: () => null }),
    Tabs: Object.assign(({ children }: { children?: unknown }) => children ?? null, { Screen: () => null }),
    Redirect: ({ href }: { href: string }) => {
      const { Text } = require("react-native");
      return React.createElement(Text, null, `redirect:${href}`);
    },
  };
});

// área segura com medidas fixas (sem depender do aparelho)
jest.mock("react-native-safe-area-context", () => require("react-native-safe-area-context/jest/mock").default);

// os testes não devem poluir a saída com os console.error esperados das telas
beforeEach(() => {
  jest.clearAllMocks();
  jest.spyOn(console, "error").mockImplementation(() => undefined);
});

afterEach(() => {
  jest.restoreAllMocks();
});
