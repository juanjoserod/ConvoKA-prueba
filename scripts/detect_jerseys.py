#!/usr/bin/env python3
"""
detect_jerseys.py — Detección de dorsales de camisetas sin API externa.

Usa OpenCV + pytesseract (OCR gratuito) para leer números en fotos de fútbol
y luego actualiza la tabla photo_players en Supabase.

Instalación:
    pip install opencv-python pytesseract pillow requests supabase python-dotenv
    # macOS: brew install tesseract
    # Ubuntu: sudo apt-get install tesseract-ocr

Uso:
    # Procesar todas las fotos sin procesar
    python scripts/detect_jerseys.py --all

    # Procesar un partido específico (UUID del match)
    python scripts/detect_jerseys.py --match-id <uuid>

    # Procesar fotos específicas
    python scripts/detect_jerseys.py --photo-ids <uuid1> <uuid2> ...

    # Modo debug: mostrar imagen con contornos detectados
    python scripts/detect_jerseys.py --photo-ids <uuid> --debug
"""

import argparse
import os
import re
import sys
import tempfile
import urllib.request
from pathlib import Path
from typing import Optional

# ── Dependencias opcionales ────────────────────────────────────────────────────

try:
    import cv2
    import numpy as np
    from PIL import Image
    import pytesseract
except ImportError:
    print("ERROR: Instalá las dependencias primero:")
    print("  pip install opencv-python pytesseract pillow")
    print("  brew install tesseract  (macOS)")
    sys.exit(1)

try:
    from supabase import create_client, Client
except ImportError:
    print("ERROR: pip install supabase")
    sys.exit(1)

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent.parent / ".env.local")
except ImportError:
    pass  # dotenv es opcional

# ── Supabase client ────────────────────────────────────────────────────────────

SUPABASE_URL = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", "")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")

if not SUPABASE_URL or not SUPABASE_KEY:
    print("ERROR: Configurá NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY")
    sys.exit(1)

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)


# ── Detección de dorsales ──────────────────────────────────────────────────────

def preprocess_image(img: np.ndarray) -> list[np.ndarray]:
    """
    Genera múltiples versiones preprocesadas de la imagen para mejorar el OCR.
    Retorna lista de imágenes procesadas para intentar con cada una.
    """
    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)
    variants = []

    # 1. CLAHE (contraste adaptativo) + threshold
    clahe = cv2.createCLAHE(clipLimit=2.0, tileGridSize=(8, 8))
    enhanced = clahe.apply(gray)
    _, thresh1 = cv2.threshold(enhanced, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    variants.append(thresh1)

    # 2. Invertido (números claros sobre camiseta oscura)
    variants.append(cv2.bitwise_not(thresh1))

    # 3. Adaptativo
    adaptive = cv2.adaptiveThreshold(
        gray, 255, cv2.ADAPTIVE_THRESH_GAUSSIAN_C, cv2.THRESH_BINARY, 11, 2
    )
    variants.append(adaptive)

    # 4. Escala de grises simple escalada al doble
    h, w = gray.shape
    scaled = cv2.resize(gray, (w * 2, h * 2), interpolation=cv2.INTER_CUBIC)
    variants.append(scaled)

    return variants


def extract_numbers_from_region(region: np.ndarray) -> list[int]:
    """Extrae números de 1-2 dígitos (1-99) de una región de imagen."""
    numbers = set()
    variants = preprocess_image(region)

    # Config de tesseract para números solamente
    configs = [
        "--psm 6 -c tessedit_char_whitelist=0123456789",
        "--psm 8 -c tessedit_char_whitelist=0123456789",
        "--psm 10 -c tessedit_char_whitelist=0123456789",
        "--psm 7 -c tessedit_char_whitelist=0123456789",
    ]

    for variant in variants:
        for cfg in configs:
            try:
                text = pytesseract.image_to_string(variant, config=cfg).strip()
                for token in re.findall(r"\b\d{1,2}\b", text):
                    n = int(token)
                    if 1 <= n <= 99:
                        numbers.add(n)
            except Exception:
                pass

    return list(numbers)


def find_jersey_regions(img: np.ndarray) -> list[np.ndarray]:
    """
    Intenta aislar las zonas del torso de los jugadores usando detección
    de contornos y supresión de fondo.
    Retorna lista de recortes de imagen donde pueden estar los números.
    """
    h, w = img.shape[:2]
    regions = []

    # Si la imagen es muy pequeña, usar la imagen completa
    if w < 200 or h < 200:
        return [img]

    gray = cv2.cvtColor(img, cv2.COLOR_BGR2GRAY)

    # Detectar bordes
    blurred = cv2.GaussianBlur(gray, (5, 5), 0)
    edges = cv2.Canny(blurred, 50, 150)

    # Dilatar para conectar bordes cercanos
    kernel = cv2.getStructuringElement(cv2.MORPH_RECT, (3, 3))
    dilated = cv2.dilate(edges, kernel, iterations=2)

    # Encontrar contornos
    contours, _ = cv2.findContours(dilated, cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_SIMPLE)

    min_area = (w * h) * 0.005   # mínimo 0.5% del área total
    max_area = (w * h) * 0.25    # máximo 25% del área total

    for cnt in contours:
        area = cv2.contourArea(cnt)
        if not (min_area < area < max_area):
            continue

        x, y, bw, bh = cv2.boundingRect(cnt)

        # Filtrar regiones muy horizontales (poco probable que sean torso)
        aspect = bw / max(bh, 1)
        if aspect > 3 or aspect < 0.3:
            continue

        # Agregar margen
        pad = 10
        x1 = max(0, x - pad)
        y1 = max(0, y - pad)
        x2 = min(w, x + bw + pad)
        y2 = min(h, y + bh + pad)

        region = img[y1:y2, x1:x2]
        if region.size > 0:
            regions.append(region)

    # Si no se detectaron regiones útiles, usar franjas horizontales de la imagen
    if len(regions) < 2:
        regions = []
        strip_h = h // 4
        for i in range(4):
            strip = img[i * strip_h:(i + 1) * strip_h, :]
            regions.append(strip)

    return regions


def detect_jersey_numbers(image_path: str, debug: bool = False) -> list[int]:
    """
    Detecta números de dorsal en una imagen.
    Retorna lista de números encontrados (1-99).
    """
    img = cv2.imread(image_path)
    if img is None:
        return []

    h, w = img.shape[:2]

    # Escalar si la imagen es muy grande (>2MP)
    max_dim = 1200
    if max(h, w) > max_dim:
        scale = max_dim / max(h, w)
        img = cv2.resize(img, (int(w * scale), int(h * scale)))

    found_numbers: set[int] = set()

    # 1. Analizar imagen completa
    full_numbers = extract_numbers_from_region(img)
    found_numbers.update(full_numbers)

    # 2. Analizar regiones detectadas
    regions = find_jersey_regions(img)
    for region in regions:
        if region.shape[0] > 20 and region.shape[1] > 20:
            nums = extract_numbers_from_region(region)
            found_numbers.update(nums)

    if debug:
        # Mostrar imagen con resultados
        debug_img = img.copy()
        text = f"Detectados: {sorted(found_numbers)}"
        cv2.putText(debug_img, text, (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 255, 0), 2)
        cv2.imshow("Deteccion de dorsales", debug_img)
        cv2.waitKey(0)
        cv2.destroyAllWindows()
        print(f"  Números detectados: {sorted(found_numbers)}")

    return sorted(found_numbers)


# ── Supabase helpers ───────────────────────────────────────────────────────────

def download_image(url: str) -> Optional[str]:
    """Descarga una imagen a un archivo temporal. Retorna la ruta o None."""
    try:
        suffix = ".jpg"
        for ext in [".png", ".webp", ".gif"]:
            if ext in url.lower():
                suffix = ext
                break

        tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=15) as response:
            tmp.write(response.read())
        tmp.close()
        return tmp.name
    except Exception as e:
        print(f"  ⚠️  Error al descargar {url}: {e}")
        return None


def get_photos(photo_ids: Optional[list[str]] = None, match_id: Optional[str] = None, all_unprocessed: bool = False):
    """Obtiene fotos desde Supabase."""
    query = supabase.table("photos").select("id, url")

    if photo_ids:
        query = query.in_("id", photo_ids)
    elif match_id:
        query = query.eq("match_id", match_id)
    elif all_unprocessed:
        # Obtener todas las fotos
        all_resp = supabase.table("photos").select("id").execute()
        all_ids = [r["id"] for r in (all_resp.data or [])]

        # Obtener las ya procesadas
        proc_resp = supabase.table("photo_players").select("photo_id").execute()
        processed = {r["photo_id"] for r in (proc_resp.data or [])}

        unprocessed = [pid for pid in all_ids if pid not in processed]
        if not unprocessed:
            return []
        query = supabase.table("photos").select("id, url").in_("id", unprocessed)

    resp = query.execute()
    return resp.data or []


def get_dorsal_map() -> dict[int, str]:
    """Retorna {dorsal: player_id} para todos los jugadores con dorsal."""
    resp = supabase.table("profiles").select("id, dorsal").eq("role", "jugador").execute()
    result = {}
    for p in (resp.data or []):
        if p.get("dorsal") is not None:
            result[int(p["dorsal"])] = p["id"]
    return result


def save_associations(photo_id: str, player_ids_by_dorsal: dict[int, str]) -> int:
    """Guarda las asociaciones photo ↔ player en Supabase. Retorna cantidad insertada."""
    if not player_ids_by_dorsal:
        return 0

    rows = [
        {"photo_id": photo_id, "player_id": pid, "detected_dorsal": dorsal}
        for dorsal, pid in player_ids_by_dorsal.items()
    ]

    resp = supabase.table("photo_players").upsert(rows, on_conflict="photo_id,player_id").execute()
    return len(resp.data or [])


# ── Main ───────────────────────────────────────────────────────────────────────

def main():
    parser = argparse.ArgumentParser(description="Detectar dorsales en fotos de fútbol")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--all", action="store_true", help="Procesar todas las fotos sin procesar")
    group.add_argument("--match-id", metavar="UUID", help="Procesar fotos de un partido")
    group.add_argument("--photo-ids", metavar="UUID", nargs="+", help="Procesar fotos específicas")
    parser.add_argument("--debug", action="store_true", help="Mostrar imagen con detecciones")
    args = parser.parse_args()

    # 1. Obtener fotos a procesar
    print("🔍 Obteniendo fotos desde Supabase...")
    if args.all:
        photos = get_photos(all_unprocessed=True)
    elif args.match_id:
        photos = get_photos(match_id=args.match_id)
    else:
        photos = get_photos(photo_ids=args.photo_ids)

    if not photos:
        print("✅ No hay fotos para procesar.")
        return

    print(f"📸 {len(photos)} fotos a procesar")

    # 2. Obtener mapa de dorsales → players
    dorsal_map = get_dorsal_map()
    print(f"👥 {len(dorsal_map)} jugadores con dorsal registrado: {sorted(dorsal_map.keys())}")

    # 3. Procesar cada foto
    total_processed = 0
    total_associations = 0

    for i, photo in enumerate(photos, 1):
        photo_id = photo["id"]
        url = photo["url"]
        print(f"\n[{i}/{len(photos)}] {photo_id[:8]}... → {url[:60]}")

        # Descargar imagen
        tmp_path = download_image(url)
        if not tmp_path:
            print("  ⏭️  Saltando (error de descarga)")
            continue

        try:
            # Detectar dorsales
            detected = detect_jersey_numbers(tmp_path, debug=args.debug)
            print(f"  🔢 Dorsales detectados: {detected}")

            # Cruzar con jugadores
            matched: dict[int, str] = {}
            for num in detected:
                if num in dorsal_map:
                    matched[num] = dorsal_map[num]
                    print(f"  ✅ Dorsal {num} → jugador {dorsal_map[num][:8]}...")

            if not detected:
                print("  ℹ️  Sin números detectados")
            elif not matched:
                print("  ℹ️  Números detectados pero no coinciden con ningún jugador")

            # Guardar en Supabase
            saved = save_associations(photo_id, matched)
            if saved > 0:
                print(f"  💾 {saved} asociaciones guardadas")

            total_associations += saved
        finally:
            os.unlink(tmp_path)

        total_processed += 1

    print(f"\n{'─' * 50}")
    print(f"✅ Procesadas: {total_processed}/{len(photos)} fotos")
    print(f"🔗 Asociaciones creadas: {total_associations}")


if __name__ == "__main__":
    main()
