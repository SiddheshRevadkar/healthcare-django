import json
import requests
import urllib.parse
from django.http import JsonResponse, HttpResponseBadRequest
from django.shortcuts import render
from django.views.decorators.csrf import csrf_exempt

def index(request):
    return render(request, "index.html")

def mymemory_translate_en_to_hi(text):
    """
    Use MyMemory free API to translate English -> Hindi.
    MyMemory returns a JSON with responseData.translatedText.
    We'll use a safe GET call.
    """
    try:
        encoded = urllib.parse.quote(text)
        url = f"https://api.mymemory.translated.net/get?q={encoded}&langpair=en|hi"
        r = requests.get(url, timeout=10)
        if r.status_code == 200:
            j = r.json()
            # Primary field
            translated = j.get("responseData", {}).get("translatedText")
            if translated:
                return translated
    except Exception as e:
        print("mymemory_translate error:", e)
    return None

@csrf_exempt
def api_translate(request):
    """
    POST {"text": "...", "target_lang":"hi-IN" }
    Attempts:
      1) Use MyMemory (free) with appropriate language pair.
      2) If MyMemory fails, return demo-mode mapping fallback.
    """
    if request.method != "POST":
        return HttpResponseBadRequest("POST required")
    try:
        data = json.loads(request.body.decode("utf-8"))
        text = data.get("text", "")
        target = data.get("target_lang", "hi")

        if not text:
            return JsonResponse({"error": "no_text"}, status=400)

        # Normalize short language code (en-US -> en)
        if isinstance(target, str) and '-' in target:
            target_short = target.split('-')[0]
        else:
            target_short = target

        print("api_translate: text:", text[:120], "target_short:", target_short)

        # Only implement English <-> Hindi reliably with MyMemory in this demo
        translated = None
        if target_short == "hi":
            # assume source is English
            translated = mymemory_translate_en_to_hi(text)
        elif target_short == "en":
            # MyMemory expects langpair hi|en for Hindi->English
            try:
                encoded = urllib.parse.quote(text)
                url = f"https://api.mymemory.translated.net/get?q={encoded}&langpair=hi|en"
                r = requests.get(url, timeout=10)
                if r.status_code == 200:
                    j = r.json()
                    translated = j.get("responseData", {}).get("translatedText")
            except Exception as e:
                print("mymemory hi->en error:", e)
        else:
            # For other targets, attempt en->target (may or may not work)
            try:
                encoded = urllib.parse.quote(text)
                url = f"https://api.mymemory.translated.net/get?q={encoded}&langpair=en|{target_short}"
                r = requests.get(url, timeout=10)
                if r.status_code == 200:
                    j = r.json()
                    translated = j.get("responseData", {}).get("translatedText")
            except Exception as e:
                print("mymemory other error:", e)

        if translated:
            print("api_translate: translated result obtained.")
            return JsonResponse({"translated": translated})

        # ---------- Demo fallback mapping ----------
        # If remote service failed or returned nothing, return readable demo-mode translation.
        print("api_translate: MyMemory failed - using demo fallback.")
        demo_map = {
            "fever": "बुखार",
            "cough": "खांसी",
            "allergic": "एलर्जी",
            "pain": "दर्द",
            "breathing": "साँस",
            "since yesterday": "कल से",
            "yesterday": "कल",
            "since": "से",
            "headache": "सरदर्द",
            "vomit": "उल्टी"
        }
        translated_sim = text
        # simple lower-case replace to be more robust
        t_lower = translated_sim.lower()
        for en, hi in demo_map.items():
            if en in t_lower:
                # replace case-insensitively by finding index and substituting
                # naive approach: replace occurrences in original string
                translated_sim = translated_sim.replace(en, hi).replace(en.capitalize(), hi)
        # prepend marker so you know it's demo-mode
        return JsonResponse({"translated": "[demo-mode] " + translated_sim}, status=200)

    except Exception as e:
        print("api_translate exception:", e)
        return JsonResponse({"error":"server_error","details": str(e)}, status=500)
