import { roleLabel, toRole } from "@/types/usuario";

test("toRole aceita só ADMIN e trata o resto como USER", () => {
  expect(toRole("admin")).toBe("ADMIN");
  expect(toRole("ADMIN")).toBe("ADMIN");
  expect(toRole("USER")).toBe("USER");
  expect(toRole(undefined)).toBe("USER");
  expect(toRole("qualquer")).toBe("USER");
});

test("roleLabel traduz o cargo", () => {
  expect(roleLabel("ADMIN")).toBe("Administrador");
  expect(roleLabel(null)).toBe("Funcionário");
});
