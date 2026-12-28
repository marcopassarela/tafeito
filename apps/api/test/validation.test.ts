import { test } from "node:test";
import assert from "node:assert/strict";
import { isValidDocument } from "../src/validators/schemas.js";

test("CPF e CNPJ", () => {
  for (const ok of ["52998224725", "11222333000181", "12ABC34501DE35"]) assert.ok(isValidDocument(ok), ok);
  for (const no of ["52998224724", "11111111111", "11222333000180", "abc"]) assert.ok(!isValidDocument(no), no);
});
