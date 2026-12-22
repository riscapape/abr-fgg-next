'use server'

import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/auth'
import {
  saveGameData,
  saveSeasonPlanForUser,
  saveTestDataForUser
} from '@/lib/services/user-data'

export async function saveGame(payload: {
  car: Record<string, unknown>
  driver: Record<string, unknown>
  race: Record<string, unknown>
}) {
  const user = await requireUser()
  await saveGameData(user.id, payload)
  revalidatePath('/dados')
  revalidatePath('/dashboard')
}

export async function saveStrategyData(payload: {
  air_temp: number
  ct_risk: number
  pit_time: number
}) {
  const user = await requireUser()
  await saveGameData(user.id, {
    car: {},
    driver: {},
    race: {
      air_temp: payload.air_temp,
      ct_risk: payload.ct_risk,
      pit_time: payload.pit_time
    }
  })
  revalidatePath('/estrategias')
}

export async function saveTestData(formData: FormData) {
  const user = await requireUser()
  const testTemp = Number(formData.get('test_temp') ?? 0)
  const testWeather = String(formData.get('test_weather') ?? 'seco')

  await saveTestDataForUser(user.id, testTemp, testWeather)
  revalidatePath('/testes')
}

export async function saveSeasonPlan(
  seasonId: string,
  rows: {
    race_number: number
    risk: number
    test_laps: number
    actions: Record<string, unknown>
  }[]
) {
  const user = await requireUser()
  await saveSeasonPlanForUser(user.id, seasonId, rows)
  revalidatePath('/planejamento')
}
