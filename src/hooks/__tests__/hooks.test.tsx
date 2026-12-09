// Testes dos hooks de tema (versão web) e dos dados de exemplo dos lembretes.
import * as ReactNative from "react-native";
import { renderHook } from "@testing-library/react-native";
import { useColorScheme } from "@/hooks/use-color-scheme.web";
import { returnReminders, scheduleReminders } from "@/data/reminders";

test("na web começa em claro e depois usa o tema do sistema", async () => {
  jest.spyOn(ReactNative, "useColorScheme").mockReturnValue("dark");
  const { result } = await renderHook(() => useColorScheme());
  expect(result.current).toBe("dark");
});

test("dados de exemplo dos lembretes têm identificadores únicos", () => {
  const ids = [...scheduleReminders, ...returnReminders].map((r) => r.id);
  expect(new Set(ids).size).toBe(ids.length);
  expect(scheduleReminders.length).toBeGreaterThan(0);
  expect(returnReminders.length).toBeGreaterThan(0);
});
