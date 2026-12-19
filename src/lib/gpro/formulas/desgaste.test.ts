import test from 'node:test'
import assert from 'node:assert/strict'
import { calculatePartWear, driverCoef, levelCoef } from './desgaste'
import type { CarFormula, DriverFormula, TrackFormula } from './types'

const driver: DriverFormula = {
  concentration: 0,
  talent: 0,
  aggression: 0,
  experience: 0,
  technical_knowledge: 0,
  endurance: 0,
  charisma: 0,
  motivation: 0,
  reputation: 0,
  weight_kg: 0,
  age: 0
}

test('levelCoef mantém o polinômio para níveis 1–9', () => {
  assert.ok(Math.abs(levelCoef(1) - 0.023) < 1e-6)
  assert.ok(Math.abs(levelCoef(5) - 0.0045) < 1e-6)
  assert.ok(Math.abs(levelCoef(8) - 0.013) < 1e-6)
  assert.ok(Math.abs(levelCoef(9) - 0.023) < 1e-6)
  for (let lvl = 1; lvl <= 9; lvl++) {
    assert.ok(Number.isFinite(levelCoef(lvl)))
    assert.ok(levelCoef(lvl) > 0)
  }
})

test('levelCoef satura nos extremos em vez de extrapolar negativo', () => {
  assert.equal(levelCoef(0), levelCoef(1))
  assert.equal(levelCoef(-5), levelCoef(1))
  assert.equal(levelCoef(10), levelCoef(9))
  assert.equal(levelCoef(100), levelCoef(9))
  assert.ok(levelCoef(10) > 0)
})

test('calculatePartWear arredonda para cima e clampa níveis altíssimos', () => {
  const track = { wear_chassis: 21.25 } as TrackFormula
  const car = { chassis_lvl: 5 } as CarFormula

  assert.equal(calculatePartWear(track, driver, car, 'Cha', 0), 22)
  // 21.25 * (1 + 50 * 0.0045) = 26.03125 -> ceil 27
  assert.equal(calculatePartWear(track, driver, car, 'Cha', 50), 27)

  const highCar = { chassis_lvl: 10 } as CarFormula
  const nineCar = { chassis_lvl: 9 } as CarFormula
  assert.equal(
    calculatePartWear(track, driver, highCar, 'Cha', 50),
    calculatePartWear(track, driver, nineCar, 'Cha', 50)
  )
})

test('driverCoef reduce o desgaste conforme os atributos atuais', () => {
  assert.equal(driverCoef(driver), 1)
  const skilled: DriverFormula = { ...driver, concentration: 200, talent: 150, experience: 200 }
  assert.ok(driverCoef(skilled) > 1)
  assert.equal(driverCoef(skilled), (1 + 200 * 0.0008) * (1 + 150 * 0.0005) * (1 + 200 * 0.0005))
})
