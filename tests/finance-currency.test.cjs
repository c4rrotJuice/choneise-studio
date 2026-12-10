const assert = require("node:assert/strict")
const fs = require("node:fs")
const Module = require("node:module")
const path = require("node:path")
const test = require("node:test")
const ts = require("typescript")

const sourcePath = path.resolve(__dirname, "../lib/finance/currency.ts")
const source = fs.readFileSync(sourcePath, "utf8")
const compiled = ts.transpileModule(source, {
  compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.CommonJS },
}).outputText
const financeModule = new Module(sourcePath, module)
financeModule.filename = sourcePath
financeModule.paths = Module._nodeModulePaths(path.dirname(sourcePath))
financeModule._compile(compiled, sourcePath)
const {
  addMoney,
  formatMoney,
  moneyFromDecimal,
  moneyToDecimal,
  multiplyMoneyByQuantity,
  percentageOfMoney,
  sumMoney,
} = financeModule.exports

test("UGX stores whole shillings and USD stores cents", () => {
  assert.equal(moneyToDecimal(moneyFromDecimal("1234567", "UGX")), "1234567")
  assert.equal(moneyToDecimal(moneyFromDecimal("1234.50", "USD")), "1234.50")
  assert.throws(() => moneyFromDecimal("1.5", "UGX"), RangeError)
  assert.throws(() => moneyFromDecimal("1.001", "USD"), RangeError)
})

test("addition and quantity multiplication stay exact", () => {
  const first = moneyFromDecimal("12.34", "USD")
  const second = moneyFromDecimal("0.66", "USD")
  assert.equal(moneyToDecimal(addMoney(first, second)), "13.00")
  assert.equal(moneyToDecimal(multiplyMoneyByQuantity(first, "2.5")), "30.85")
})

test("percentage calculations round half away from zero", () => {
  assert.equal(moneyToDecimal(percentageOfMoney(moneyFromDecimal("0.01", "USD"), "50")), "0.01")
  assert.equal(moneyToDecimal(percentageOfMoney(moneyFromDecimal("19.99", "USD"), "7.5")), "1.50")
})

test("currency groups cannot be added without explicit conversion", () => {
  assert.throws(() => addMoney(moneyFromDecimal("1", "UGX"), moneyFromDecimal("1.00", "USD")), /without an explicit conversion/)
  assert.throws(() => sumMoney([moneyFromDecimal("1.00", "USD")], "UGX"), /without an explicit conversion/)
})

test("formatting preserves currency and grouping", () => {
  const formatted = formatMoney(moneyFromDecimal("1234567.89", "USD"), "en-US")
  assert.match(formatted, /1,234,567/)
  assert.match(formatted, /USD|\$/)
  assert.equal(formatMoney(moneyFromDecimal("1250000", "UGX"), "en-UG").includes("1,250,000"), true)
})
