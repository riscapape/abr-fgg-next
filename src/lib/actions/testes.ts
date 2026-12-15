'use server'

import { revalidatePath } from 'next/cache'
import { requireUser } from '@/lib/auth'
import { saveTestDataForUser } from '@/lib/services/user-data'

export async function saveTestData(formData: FormData) {
  const user = await requireUser()
  const testTemp = Number(formData.get('test_temp') ?? 0)
  const testWeather = String(formData.get('test_weather') ?? 'seco')

  await saveTestDataForUser(user.id, testTemp, testWeather)
  revalidatePath('/testes')
}
