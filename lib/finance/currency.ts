export const BUSINESS_CURRENCIES = ["UGX", "USD"] as const

export type BusinessCurrency = (typeof BUSINESS_CURRENCIES)[number]

export const DEFAULT_BUSINESS_CURRENCY: BusinessCurrency = "UGX"

const CURRENCY_PRECISION: Record<BusinessCurrency, number> = {
  UGX: 0,
  USD: 2,
}

const CURRENCY_LOCALE: Record<BusinessCurrency, string> = {
  UGX: "en-UG",
  USD: "en-US",
}

const RATE_SCALE_DIGITS = 6
const RATE_SCALE = BigInt(10) ** BigInt(RATE_SCALE_DIGITS)

export type Money = {
  currency: BusinessCurrency
  /** Integer minor units: shillings for UGX, cents for USD. */
  minorUnits: bigint
}

export function isBusinessCurrency(currency: string): currency is BusinessCurrency {
  return BUSINESS_CURRENCIES.includes(currency as BusinessCurrency)
}

function assertCurrency(currency: string): asserts currency is BusinessCurrency {
  if (!isBusinessCurrency(currency)) {
    throw new RangeError(`Unsupported business currency: ${currency}`)
  }
}

function parseScaledDecimal(
  input: string,
  scaleDigits: number,
  allowNegative: boolean,
): bigint {
  const value = input.trim()
  const match = /^(-?)(\d+)(?:\.(\d+))?$/.exec(value)

  if (!match || (match[1] === "-" && !allowNegative)) {
    throw new TypeError(`Invalid decimal value: ${input}`)
  }

  const [, sign, wholePart, fractionPart = ""] = match
  const discardedDigits = fractionPart.slice(scaleDigits)
  if (discardedDigits && /[1-9]/.test(discardedDigits)) {
    throw new RangeError(`Value has more than ${scaleDigits} decimal places: ${input}`)
  }

  const scale = BigInt(10) ** BigInt(scaleDigits)
  const fraction = fractionPart.slice(0, scaleDigits).padEnd(scaleDigits, "0")
  const magnitude = BigInt(wholePart) * scale + BigInt(fraction || "0")
  return sign === "-" ? -magnitude : magnitude
}

function roundRatio(numerator: bigint, denominator: bigint): bigint {
  if (denominator <= BigInt(0)) throw new RangeError("Denominator must be positive")

  const negative = numerator < BigInt(0)
  const magnitude = negative ? -numerator : numerator
  let quotient = magnitude / denominator
  const remainder = magnitude % denominator

  // Round half away from zero, consistently on server and client runtimes.
  if (remainder * BigInt(2) >= denominator) quotient += BigInt(1)
  return negative ? -quotient : quotient
}

export function currencyPrecision(currency: BusinessCurrency): number {
  assertCurrency(currency)
  return CURRENCY_PRECISION[currency]
}

/** Parse a decimal string from an input or PostgreSQL numeric into exact units. */
export function moneyFromDecimal(
  amount: string,
  currency: BusinessCurrency,
): Money {
  const precision = currencyPrecision(currency)
  return {
    currency,
    minorUnits: parseScaledDecimal(amount, precision, true),
  }
}

/** Convert exact integer units to the decimal string stored in numeric columns. */
export function moneyToDecimal(money: Money): string {
  const precision = currencyPrecision(money.currency)
  const negative = money.minorUnits < BigInt(0)
  const magnitude = negative ? -money.minorUnits : money.minorUnits
  const scale = BigInt(10) ** BigInt(precision)
  const whole = magnitude / scale
  const fraction = magnitude % scale
  const sign = negative ? "-" : ""

  if (precision === 0) return `${sign}${whole}`
  return `${sign}${whole}.${fraction.toString().padStart(precision, "0")}`
}

export function addMoney(left: Money, right: Money): Money {
  assertSameCurrency(left, right)
  return { currency: left.currency, minorUnits: left.minorUnits + right.minorUnits }
}

export function subtractMoney(left: Money, right: Money): Money {
  assertSameCurrency(left, right)
  return { currency: left.currency, minorUnits: left.minorUnits - right.minorUnits }
}

export function sumMoney(values: readonly Money[], currency: BusinessCurrency): Money {
  return values.reduce<Money>((sum, value) => addMoney(sum, value), {
    currency,
    minorUnits: BigInt(0),
  })
}

/** Multiply a unit price by a decimal quantity without converting to float. */
export function multiplyMoneyByQuantity(money: Money, quantity: string): Money {
  const quantityScale = BigInt(10) ** BigInt(RATE_SCALE_DIGITS)
  const quantityUnits = parseScaledDecimal(quantity, RATE_SCALE_DIGITS, false)
  return {
    currency: money.currency,
    minorUnits: roundRatio(money.minorUnits * quantityUnits, quantityScale),
  }
}

/** Calculate a percentage amount with exact arithmetic and half-away rounding. */
export function percentageOfMoney(money: Money, percentage: string): Money {
  const percentageUnits = parseScaledDecimal(percentage, RATE_SCALE_DIGITS, false)
  return {
    currency: money.currency,
    minorUnits: roundRatio(money.minorUnits * percentageUnits, BigInt(100) * RATE_SCALE),
  }
}

/** Format money without converting large amounts through an imprecise Number. */
export function formatMoney(
  money: Money,
  locale: string = CURRENCY_LOCALE[money.currency],
): string {
  const precision = currencyPrecision(money.currency)
  const negative = money.minorUnits < BigInt(0)
  const magnitude = negative ? -money.minorUnits : money.minorUnits
  const scale = BigInt(10) ** BigInt(precision)
  const whole = magnitude / scale
  const fraction = (magnitude % scale).toString().padStart(precision, "0")
  const wholeText = new Intl.NumberFormat(locale, {
    maximumFractionDigits: 0,
    useGrouping: true,
  }).format(whole)
  const template = new Intl.NumberFormat(locale, {
    style: "currency",
    currency: money.currency,
    minimumFractionDigits: precision,
    maximumFractionDigits: precision,
  }).formatToParts(negative ? -1 : 1)

  let insertedWhole = false
  return template
    .map((part) => {
      if (part.type === "integer") {
        if (insertedWhole) return ""
        insertedWhole = true
        return wholeText
      }
      if (part.type === "group") return ""
      if (part.type === "fraction") return fraction
      return part.value
    })
    .join("")
}

function assertSameCurrency(left: Money, right: Money): void {
  if (left.currency !== right.currency) {
    throw new TypeError(
      `Cannot combine ${left.currency} and ${right.currency} without an explicit conversion`,
    )
  }
}
