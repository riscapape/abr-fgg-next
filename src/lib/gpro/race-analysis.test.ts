import test from 'node:test'
import assert from 'node:assert/strict'
import { mapRaceAnalysisTelemetry, type GproRaceAnalysisResponse } from './race-analysis'

test('mapRaceAnalysisTelemetry preserva boostLap por volta', () => {
  const response: GproRaceAnalysisResponse = {
    selSeasonNb: 104,
    selRaceNb: 6,
    trackName: 'Losail',
    group: 'Amateur',
    startFuel: 136,
    finishFuel: 50,
    finishTyres: 83,
    laps: [
      {
        idx: 1,
        lapTime: '1:35.000',
        boostLap: 2,
        pos: 10,
        tyres: 'Soft',
        weather: 'Sunny',
        temp: 25,
        hum: 30,
        events: []
      },
      {
        idx: 2,
        lapTime: '1:36.000',
        boostLap: 0,
        pos: 10,
        tyres: 'Soft',
        weather: 'Sunny',
        temp: 25,
        hum: 30,
        events: []
      },
      {
        idx: 3,
        lapTime: '1:37.000',
        boostLap: '3',
        pos: 11,
        tyres: 'Soft',
        weather: 'Rain',
        temp: 22,
        hum: 60,
        events: []
      }
    ]
  }

  const mapped = mapRaceAnalysisTelemetry(response)
  assert.ok(mapped)
  assert.deepEqual(
    mapped.race.laps.map(lap => lap.boost_lap),
    [2, 0, 3]
  )
  assert.equal(mapped.race.laps[0]?.weather_is_rain, false)
  assert.equal(mapped.race.laps[2]?.weather_is_rain, true)
})
