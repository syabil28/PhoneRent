package expo.modules.phonerentalarm

import android.content.Context
import org.json.JSONArray
import org.json.JSONObject

data class Alarm(val id: Int, val at: Long, val title: String, val body: String)

data class SoundConfig(val soundId: String, val uri: String?, val volume: Float)

/** Data alarm disimpan di sisi native supaya tetap terbaca saat JavaScript tidak berjalan. */
object AlarmStore {
  private const val PREFS = "phonerent_alarm"
  private const val KEY_ALARMS = "alarms"
  private const val KEY_ACKS = "acks"
  private const val KEY_SOUND = "sound"

  private fun prefs(context: Context) = context.getSharedPreferences(PREFS, Context.MODE_PRIVATE)

  fun parseAlarms(json: String): List<Alarm> {
    val array = JSONArray(json)
    return (0 until array.length()).map { i ->
      val o = array.getJSONObject(i)
      Alarm(o.getInt("id"), o.getLong("at"), o.getString("title"), o.getString("body"))
    }
  }

  fun alarms(context: Context): List<Alarm> =
    runCatching { parseAlarms(prefs(context).getString(KEY_ALARMS, "[]")!!) }.getOrDefault(emptyList())

  fun find(context: Context, id: Int): Alarm? = alarms(context).firstOrNull { it.id == id }

  fun saveAlarms(context: Context, alarms: List<Alarm>) {
    val array = JSONArray()
    alarms.forEach {
      array.put(JSONObject().put("id", it.id).put("at", it.at).put("title", it.title).put("body", it.body))
    }
    prefs(context).edit().putString(KEY_ALARMS, array.toString()).commit()
  }

  /** Alarm yang sudah dimatikan pengguna, dicatat bersama jatuh temponya. */
  fun isAcknowledged(context: Context, alarm: Alarm): Boolean =
    acks(context).optLong(alarm.id.toString(), -1L) == alarm.at

  fun acknowledge(context: Context, alarm: Alarm) {
    saveAcks(context, acks(context).put(alarm.id.toString(), alarm.at))
  }

  fun clearAcknowledged(context: Context, id: Int) {
    val acks = acks(context)
    if (!acks.has(id.toString())) return
    acks.remove(id.toString())
    saveAcks(context, acks)
  }

  private fun acks(context: Context): JSONObject =
    runCatching { JSONObject(prefs(context).getString(KEY_ACKS, "{}")!!) }.getOrDefault(JSONObject())

  private fun saveAcks(context: Context, acks: JSONObject) {
    prefs(context).edit().putString(KEY_ACKS, acks.toString()).commit()
  }

  fun parseSound(json: String): SoundConfig {
    val o = JSONObject(json)
    return SoundConfig(
      o.optString("soundId", "beep"),
      if (o.isNull("uri")) null else o.optString("uri").ifEmpty { null },
      o.optDouble("volume", 1.0).toFloat().coerceIn(0f, 1f)
    )
  }

  fun sound(context: Context): SoundConfig =
    runCatching { parseSound(prefs(context).getString(KEY_SOUND, "{}")!!) }
      .getOrDefault(SoundConfig("beep", null, 1f))

  fun saveSound(context: Context, json: String) {
    prefs(context).edit().putString(KEY_SOUND, json).commit()
  }
}
