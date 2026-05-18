#!/usr/bin/env python3
"""
detect_faces.py — Asociación experimental foto ↔ jugador usando fotos de perfil.

Idea:
- Baja las fotos de perfil de los jugadores que tengan `photo_url`
- Calcula encodings faciales con `face_recognition`
- Recorre las fotos de galería y compara los rostros detectados contra ese set
- Guarda asociaciones en `photo_players`

Requisitos:
    pip install face_recognition pillow requests supabase python-dotenv

Uso:
    python scripts/detect_faces.py --all
    python scripts/detect_faces.py --unprocessed
    python scripts/detect_faces.py --match-id <uuid>
    python scripts/detect_faces.py --photo-ids <uuid1> <uuid2>
    python scripts/detect_faces.py --all --dry-run
    python scripts/detect_faces.py --all --dry-run --show-rejections
    python scripts/detect_faces.py --all --profile-refs-only --dry-run
    python scripts/detect_faces.py --all --replace-face-tags

- Es mejor usar fotos de perfil de frente, con buena luz y un solo rostro.
- Si una foto de perfil tiene varias caras, se usa la cara más grande como referencia.
- Podés mejorar el reconocimiento etiquetando manualmente 3-5 fotos claras por jugador; el script las usa como referencia por defecto.
- No va a detectar bien jugadores de espaldas, muy lejos o con la cara tapada.
- Para Simon y Teo, aunque no tengan dorsal, sí podrían aparecer por cara si tienen foto de perfil usable.
"""

from __future__ import annotations

import argparse
import os
import sys
import tempfile
import urllib.request
from pathlib import Path
from typing import Optional
from urllib.parse import quote

try:
    import face_recognition
except ImportError:
    print("ERROR: falta la librería 'face_recognition'")
    print("Instalación sugerida:")
    print("  pip install face_recognition pillow requests supabase python-dotenv")
    sys.exit(1)

try:
    from supabase import create_client, Client
    from postgrest.exceptions import APIError
except ImportError:
    print("ERROR: falta la librería 'supabase'")
    print("  pip install supabase")
    sys.exit(1)

try:
    from dotenv import load_dotenv
    load_dotenv(Path(__file__).parent.parent / ".env.local")
except ImportError:
    pass


SUPABASE_URL = os.environ.get("NEXT_PUBLIC_SUPABASE_URL", "")
SUPABASE_KEY = os.environ.get("SUPABASE_SERVICE_ROLE_KEY", "")
if not SUPABASE_URL or not SUPABASE_KEY:
    print("ERROR: Configurá NEXT_PUBLIC_SUPABASE_URL y SUPABASE_SERVICE_ROLE_KEY")
    sys.exit(1)

supabase: Client = create_client(SUPABASE_URL, SUPABASE_KEY)
MATCH_TOLERANCE = float(os.environ.get("FACE_MATCH_TOLERANCE", "0.42"))
MATCH_MARGIN = float(os.environ.get("FACE_MATCH_MARGIN", "0.06"))
MIN_FACE_AREA_RATIO = float(os.environ.get("FACE_MIN_AREA_RATIO", "0.0025"))
PHOTO_PLAYERS_SQL = "supabase-migration-patch.sql"
APP_BASE_URL = os.environ.get("NEXT_PUBLIC_APP_URL") or os.environ.get("APP_BASE_URL") or "http://localhost:3000"


def download_image(url: str) -> Optional[str]:
    try:
        suffix = ".jpg"
        for ext in [".png", ".webp", ".jpeg"]:
            if ext in url.lower():
                suffix = ext
                break

        tmp = tempfile.NamedTemporaryFile(delete=False, suffix=suffix)
        req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0"})
        with urllib.request.urlopen(req, timeout=20) as response:
            tmp.write(response.read())
        tmp.close()
        return tmp.name
    except Exception as exc:
        print(f"  ⚠️  Error al descargar {url}: {exc}")
        return None


def get_target_photos(
    photo_ids: Optional[list[str]],
    match_id: Optional[str],
    all_photos: bool,
    all_unprocessed: bool,
):
    query = supabase.table("photos").select("id, url, caption, match_id, match:matches(opponent, date)")

    try:
        if photo_ids:
          return (query.in_("id", photo_ids).execute().data or [])

        if match_id:
          return (query.eq("match_id", match_id).execute().data or [])

        if all_photos:
          return query.execute().data or []

        if all_unprocessed:
          all_resp = query.execute()
          all_photos = all_resp.data or []

          processed_resp = supabase.table("photo_players").select("photo_id").execute()
          processed_ids = {row["photo_id"] for row in (processed_resp.data or [])}
          return [photo for photo in all_photos if photo["id"] not in processed_ids]
    except APIError as exc:
        if getattr(exc, "code", None) == "PGRST205" or "photo_players" in str(exc):
            print("")
            print("ERROR: falta la tabla public.photo_players en Supabase.")
            print("Esta tabla guarda la relación foto ↔ jugador para que las fotos aparezcan en la galería de cada jugador.")
            print(f"Solución: ejecutá la sección 'Photo to player associations' de {PHOTO_PLAYERS_SQL} en Supabase SQL Editor.")
            print("")
        raise

    return []


def face_area(location) -> int:
    top, right, bottom, left = location
    return max(0, bottom - top) * max(0, right - left)


def largest_face_location(face_locations):
    return max(
        face_locations,
        key=face_area,
    )


def load_reference_players(use_tagged_refs: bool = True, max_tagged_refs_per_player: int = 5):
    resp = (
        supabase.table("profiles")
        .select("id, name, nickname, photo_url")
        .eq("role", "jugador")
        .execute()
    )

    players = []
    player_names: dict[str, str] = {}
    for player in (resp.data or []):
        player_names[player["id"]] = player["name"]
        photo_url = player.get("photo_url")
        if not photo_url:
            continue

        tmp_path = download_image(photo_url)
        if not tmp_path:
            continue

        try:
            image = face_recognition.load_image_file(tmp_path)
            face_locations = face_recognition.face_locations(image)
            if len(face_locations) == 0:
                print(f"  ⚠️  {player['name']}: se esperaba 1 cara en la foto de perfil y hubo 0")
                continue

            if len(face_locations) > 1:
                print(f"  ⚠️  {player['name']}: hubo {len(face_locations)} caras en la foto de perfil; uso la más grande")
                face_locations = [largest_face_location(face_locations)]

            encodings = face_recognition.face_encodings(image, known_face_locations=face_locations)
            if len(encodings) != 1:
                print(f"  ⚠️  {player['name']}: no se pudo generar referencia facial confiable")
                continue

            players.append({
                "id": player["id"],
                "name": player["name"],
                "nickname": player.get("nickname"),
                "encoding": encodings[0],
                "source": "profile",
            })
        finally:
            os.unlink(tmp_path)

    if use_tagged_refs:
        try:
            tagged_resp = (
                supabase.table("photo_players")
                .select("player_id, detected_dorsal, detection_method, photos(id, url)")
                .execute()
            )
            tagged_rows = tagged_resp.data or []
        except APIError as exc:
            if "detection_method" not in str(exc):
                raise
            tagged_resp = (
                supabase.table("photo_players")
                .select("player_id, detected_dorsal, photos(id, url)")
                .execute()
            )
            tagged_rows = tagged_resp.data or []

        refs_by_player: dict[str, int] = {}
        for row in tagged_rows:
            detection_method = row.get("detection_method")
            legacy_manual_tag = detection_method is None and row.get("detected_dorsal") is None
            if detection_method != "manual" and not legacy_manual_tag:
                continue

            player_id = row.get("player_id")
            photo = row.get("photos") or {}
            photo_url = photo.get("url")
            if not player_id or not photo_url:
                continue
            if refs_by_player.get(player_id, 0) >= max_tagged_refs_per_player:
                continue

            tmp_path = download_image(photo_url)
            if not tmp_path:
                continue

            try:
                image = face_recognition.load_image_file(tmp_path)
                face_locations = face_recognition.face_locations(image)
                if len(face_locations) == 0:
                    continue

                # En fotos de partido puede haber varias caras; para una referencia manual usamos
                # la cara más grande como aproximación práctica.
                face_locations = [largest_face_location(face_locations)]
                encodings = face_recognition.face_encodings(image, known_face_locations=face_locations)
                if len(encodings) != 1:
                    continue

                players.append({
                    "id": player_id,
                    "name": player_names.get(player_id, player_id),
                    "nickname": None,
                    "encoding": encodings[0],
                    "source": "manual-tag",
                })
                refs_by_player[player_id] = refs_by_player.get(player_id, 0) + 1
            finally:
                os.unlink(tmp_path)

        if refs_by_player:
            print("  📌 Referencias extra por etiquetas manuales:")
            for player_id, count in sorted(refs_by_player.items(), key=lambda item: player_names.get(item[0], item[0])):
                print(f"     - {player_names.get(player_id, player_id)}: {count}")

    return players


def match_faces_in_photo(photo_url: str, references: list[dict]) -> tuple[list[dict], list[dict]]:
    tmp_path = download_image(photo_url)
    if not tmp_path:
        return [], []

    matches: list[dict] = []
    rejections: list[dict] = []

    try:
        image = face_recognition.load_image_file(tmp_path)
        image_height, image_width = image.shape[:2]
        image_area = max(1, image_height * image_width)
        face_locations = face_recognition.face_locations(image)

        usable_locations = [
            location for location in face_locations
            if face_area(location) / image_area >= MIN_FACE_AREA_RATIO
        ]

        if not usable_locations:
            return [], []

        face_encodings = face_recognition.face_encodings(image, known_face_locations=usable_locations)

        for face_encoding in face_encodings:
            distances_by_player: dict[str, dict] = {}
            for player in references:
                distance = float(face_recognition.face_distance([player["encoding"]], face_encoding)[0])
                current = distances_by_player.get(player["id"])
                if current is None or distance < current["distance"]:
                    distances_by_player[player["id"]] = {
                        "id": player["id"],
                        "name": player["name"],
                        "distance": distance,
                        "source": player.get("source", "profile"),
                    }

            ranked = sorted(distances_by_player.values(), key=lambda item: item["distance"])

            if not ranked:
                continue

            best = ranked[0]
            second_distance = ranked[1]["distance"] if len(ranked) > 1 else 99.0
            margin = second_distance - best["distance"]
            already_matched = any(match["player_id"] == best["id"] for match in matches)

            if best["distance"] <= MATCH_TOLERANCE and margin >= MATCH_MARGIN and not already_matched:
                matches.append({
                    "player_id": best["id"],
                    "name": best["name"],
                    "distance": best["distance"],
                    "margin": margin,
                })
            else:
                reason = []
                if best["distance"] > MATCH_TOLERANCE:
                    reason.append(f"distancia {best['distance']:.3f} > {MATCH_TOLERANCE:.3f}")
                if margin < MATCH_MARGIN:
                    reason.append(f"margen {margin:.3f} < {MATCH_MARGIN:.3f}")
                if already_matched:
                    reason.append("jugador ya detectado en esta foto")
                rejections.append({
                    "name": best["name"],
                    "distance": best["distance"],
                    "margin": margin,
                    "reason": ", ".join(reason),
                })
    finally:
        os.unlink(tmp_path)

    return matches, rejections


def clear_face_associations(photo_ids: list[str]) -> None:
    if not photo_ids:
        return

    try:
        supabase.table("photo_players") \
            .delete() \
            .in_("photo_id", photo_ids) \
            .eq("detection_method", "face") \
            .execute()
    except APIError as exc:
        if "detection_method" not in str(exc):
            raise
        supabase.table("photo_players") \
            .delete() \
            .in_("photo_id", photo_ids) \
            .is_("detected_dorsal", "null") \
            .execute()


def save_associations(photo_id: str, matches: list[dict], dry_run: bool) -> int:
    if not matches:
        return 0

    rows = [
        {"photo_id": photo_id, "player_id": match["player_id"], "detected_dorsal": None, "detection_method": "face"}
        for match in matches
    ]
    if dry_run:
        return len(rows)

    try:
        resp = supabase.table("photo_players").upsert(rows, on_conflict="photo_id,player_id").execute()
    except APIError as exc:
        if "detection_method" not in str(exc):
            raise
        legacy_rows = [
            {key: value for key, value in row.items() if key != "detection_method"}
            for row in rows
        ]
        resp = supabase.table("photo_players").upsert(legacy_rows, on_conflict="photo_id,player_id").execute()
    return len(resp.data or [])


def photo_label(photo: dict) -> str:
    match = photo.get("match") or {}
    if match.get("opponent"):
        date = f" · {match.get('date')}" if match.get("date") else ""
        return f"vs {match.get('opponent')}{date}"
    if photo.get("caption"):
        return str(photo["caption"])
    return "Sin partido/caption"


def admin_photo_url(photo_id: str) -> str:
    return f"{APP_BASE_URL.rstrip('/')}/admin/galeria?photo={quote(photo_id)}"


def main():
    parser = argparse.ArgumentParser(description="Asociar jugadores por reconocimiento facial")
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--all", action="store_true", help="Procesar todas las fotos de la galería")
    group.add_argument("--unprocessed", action="store_true", help="Procesar solo fotos sin ninguna asociación")
    group.add_argument("--match-id", metavar="UUID", help="Procesar fotos de un partido")
    group.add_argument("--photo-ids", metavar="UUID", nargs="+", help="Procesar fotos específicas")
    parser.add_argument("--dry-run", action="store_true", help="Mostrar coincidencias sin guardar cambios")
    parser.add_argument("--replace-face-tags", action="store_true", help="Borrar etiquetas faciales previas del lote antes de recalcular")
    parser.add_argument("--show-rejections", action="store_true", help="Mostrar los mejores candidatos rechazados por foto")
    parser.add_argument("--profile-refs-only", action="store_true", help="Usar solo fotos de perfil, ignorando referencias manuales")
    parser.add_argument("--max-tagged-refs-per-player", type=int, default=5, help="Máximo de referencias manuales por jugador")
    args = parser.parse_args()

    print("👤 Cargando fotos de perfil de referencia...")
    references = load_reference_players(
        use_tagged_refs=not args.profile_refs_only,
        max_tagged_refs_per_player=args.max_tagged_refs_per_player,
    )
    if not references:
        print("ERROR: no se pudieron generar referencias faciales válidas.")
        sys.exit(1)

    print(f"✅ Referencias listas: {len(references)} jugadores")

    target_photos = get_target_photos(args.photo_ids, args.match_id, args.all, args.unprocessed)
    if not target_photos:
        print("✅ No hay fotos para procesar.")
        return

    print(f"📸 Fotos objetivo: {len(target_photos)}")
    print(f"⚙️  Tolerancia: {MATCH_TOLERANCE} · margen mínimo vs segundo candidato: {MATCH_MARGIN} · cara mínima: {MIN_FACE_AREA_RATIO:.4f}")

    if args.replace_face_tags and not args.dry_run:
        print("🧹 Borrando etiquetas faciales previas del lote...")
        clear_face_associations([photo["id"] for photo in target_photos])

    total_saved = 0
    for index, photo in enumerate(target_photos, start=1):
        print(f"\n[{index}/{len(target_photos)}] {photo['id'][:8]}...")
        print(f"  🖼️  Foto: {photo_label(photo)}")
        print(f"  🔗 Admin: {admin_photo_url(photo['id'])}")
        print(f"  🌐 Imagen: {photo['url']}")
        matches, rejections = match_faces_in_photo(photo["url"], references)

        if not matches:
            print("  ℹ️  Sin coincidencias")
            if args.show_rejections and rejections:
                for rejection in rejections[:3]:
                    print(
                        f"  ↳ Rechazado: {rejection['name']} · "
                        f"distancia={rejection['distance']:.3f} · "
                        f"margen={rejection['margin']:.3f} · {rejection['reason']}"
                    )
            continue

        for match in matches:
            print(f"  ✅ {match['name']} · distancia={match['distance']:.3f} · margen={match['margin']:.3f}")

        saved = save_associations(photo["id"], matches, args.dry_run)
        total_saved += saved
        print(f"  💾 Coincidencias: {len(matches)} · {'simuladas' if args.dry_run else 'guardadas'}: {saved}")

    print("\n" + "─" * 50)
    print(f"✅ Proceso terminado. Asociaciones {'simuladas' if args.dry_run else 'guardadas'}: {total_saved}")


if __name__ == "__main__":
    main()
