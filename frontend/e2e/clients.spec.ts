import { expect, test } from "@playwright/test";
import { login } from "./helpers";

test("registrar varios clientes seguidos y elegir afección", async ({ page }) => {
    await login(page, "admin", "admin1234");
    await page.goto("/clientes");
    await page.getByRole("button", { name: "Nuevo cliente" }).click();

    // Sin afección elegida no se puede guardar
    await page.getByLabel("Nombre completo").fill("Laura Pineda");
    await page.getByLabel("Cédula").fill("V20000001");
    await page.getByLabel("Teléfono").fill("04141112233");
    await page.getByRole("button", { name: "Guardar y agregar otro" }).click();
    await expect(page.getByText("Elige una afección o «Ninguna»")).toBeVisible();

    // Se puede elegir una afección; «Ninguna» la reemplaza y se puede quitar de nuevo
    await page.getByRole("button", { name: "Diabetes" }).click();
    await expect(page.getByRole("button", { name: "Diabetes" })).toHaveAttribute("aria-pressed", "true");
    await page.getByRole("button", { name: "Ninguna" }).click();
    await expect(page.getByRole("button", { name: "Diabetes" })).toHaveAttribute("aria-pressed", "false");
    await page.getByRole("button", { name: "Ninguna" }).click();
    await page.getByRole("button", { name: "Látex" }).click();
    await page.getByRole("button", { name: "Guardar y agregar otro" }).click();

    // El modal sigue abierto y vacío para el siguiente cliente
    await expect(page.getByLabel("Nombre completo")).toHaveValue("");
    await page.getByLabel("Nombre completo").fill("Sofía Marín");
    await page.getByLabel("Cédula").fill("V20000002");
    await page.getByLabel("Teléfono").fill("04241112233");
    await page.getByRole("button", { name: "Ninguna" }).click();
    await page.getByRole("button", { name: "Guardar cliente" }).click();

    // La lista muestra a todos, no solo al último
    await expect(page.getByText("Laura Pineda")).toBeVisible();
    await expect(page.getByText("Sofía Marín")).toBeVisible();
    await expect(page.getByText("María Gómez")).toBeVisible();
});
