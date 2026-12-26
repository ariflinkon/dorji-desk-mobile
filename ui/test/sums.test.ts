import { describe, expect, it } from 'vitest'
import { clothNeed, inHand, flows, instalment, odd, orderSum, pressure, profit, seasonOn, priced, workerSum } from '../src/lib/calc'
import { fromSheet, toXlsx } from '../src/lib/xlsx'
import type { Rec } from '../src/lib/store'

const rec = (data: Record<string, unknown>): Rec => ({ id: Math.random().toString(36), kind: 'x', ...data }) as Rec
const at = '2026-12-10T06:00:00Z'

describe('money', () => {
  it('reckons the due of an order', () => {
    const parts = { items: [rec({ price: 600, qty: 2, extra: 50 }), rec({ price: 400 })], payments: [rec({ type: 'in', amount: 500 }), rec({ type: 'fix', amount: -100 }), rec({ type: 'refund', amount: 50 })], trials: [rec({ charge: 80 })], complaints: [rec({ amount: 30 })] }
    expect(orderSum(rec({ status: 'open', urgent: 200, discount: 100 }), parts)).toEqual({ total: 1800, paid: 350, due: 1450 })
    expect(orderSum(rec({ status: 'cancelled' }), { ...parts, payments: [rec({ type: 'in', amount: 500 })] })).toEqual({ total: 0, paid: 500, due: -500 })
  })
  it('reckons what a tailor is owed and the dadon that is left', () => {
    const worker = rec({ opening_dadon: 1000, instalment: 300 })
    const s = workerSum(worker, [rec({ type: 'piece', amount: 900 }), rec({ type: 'advance', amount: 500 }), rec({ type: 'khoraki', amount: 200 }), rec({ type: 'cut', amount: 300 }), rec({ type: 'fine', amount: 50 })])
    expect(s).toEqual({ due: 350, dadon: 1200, earned: 850 })
    expect(instalment(worker, s)).toBe(300)
    expect(instalment(worker, { due: 120, dadon: 1200 })).toBe(120)
    expect(instalment(worker, { due: -5, dadon: 1200 })).toBe(0)
  })
  it('counts profit by what was earned and used, not by what was paid', () => {
    const p = profit('2026-12-01', '2026-12-31', {
      orders: [{ order: rec({ at, status: 'open' }), total: 3000 }, { order: rec({ at, status: 'cancelled' }), total: 900 }, { order: rec({ at: '2026-11-10T06:00:00Z', status: 'open' }), total: 700 }],
      wages: [rec({ at, type: 'piece', amount: 800 }), rec({ at, type: 'khoraki', amount: 300 }), rec({ at, type: 'advance', amount: 999 })],
      vendorJobs: [rec({ sent_at: at, cost: 150 })], moves: [rec({ at, type: 'sale', qty: -2, cost: 100, amount: 260 }), rec({ at, type: 'use', qty: -1, cost: 100 }), rec({ at, type: 'buy', qty: 20, cost: 100, amount: 2000 })],
      expenses: [rec({ at, category: 'rent', amount: 500 }), rec({ at, category: 'tea', amount: 40 })],
    })
    expect(p).toMatchObject({ orders: 3000, stock: 260, sales: 3260, wages: 800, vendors: 150, cloth: 300, expenses: 540, rent: 500, net: 1470, count: 1 })
  })
  it('knows what is in the cash box', () => {
    const all = flows({ payments: [rec({ at, type: 'in', method: 'cash', amount: 700 }), rec({ at, type: 'in', method: 'bkash', amount: 100 })], wages: [rec({ at, type: 'khoraki', method: 'cash', amount: 200 }), rec({ at, type: 'piece', amount: 900 })], expenses: [rec({ at, method: 'cash', amount: 50 })], moves: [] })
    expect([inHand(all), inHand(all, 'bkash')]).toEqual([450, 100])
  })
  it('raises prices only while a season is on', () => {
    const shop = rec({ seasons: [{ name: 'Eid', percent: 20, on: true }] })
    expect([priced(500, shop), priced(500, rec({ seasons: [{ percent: 20, on: false }] })), !!seasonOn(shop)]).toEqual([600, 500, true])
  })
})
describe('work', () => {
  it('warns of measures that look wrong', () => {
    const chest = { min: 20, max: 60 }
    expect([odd(chest, 40, 'inch', 39.5), odd(chest, 400, 'inch'), odd(chest, 48, 'inch', 40), odd(chest, 101, 'cm')]).toEqual([null, 'range', 'change', null])
  })
  it('shows how full a day is', () => {
    const shop = rec({ day_weight: 10, day_orders: 10 })
    expect([pressure(undefined, shop), pressure({ orders: 1, weight: 7 }, shop), pressure({ orders: 1, weight: 7 }, shop, 4)]).toEqual(['free', 'busy', 'full'])
  })
  it('needs more cloth for a big size and for narrow cloth', () => {
    const shirt = rec({ cloth: 2 }), usual = clothNeed(shirt, 'M', 44, 1, false).cloth
    expect(usual).toBe(2)
    expect(clothNeed(shirt, 'XL', 44, 1, false).cloth).toBeGreaterThan(usual)
    expect(clothNeed(shirt, 'M', 36, 1, false).cloth).toBeGreaterThan(usual)
  })
  it('reads back the Excel file it wrote, Bangla and signs too', async () => {
    const file = toXlsx([{ name: 'ক', rows: [['নাম', 'বুক'], ['করিম & <Co>', 40.5]] }])
    expect(fromSheet(new Uint8Array(await file.arrayBuffer()))).toEqual([['নাম', 'বুক'], ['করিম & <Co>', '40.5']])
  })
})
