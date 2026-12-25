"""
Personalized Stories & Reels recommendation engine.

Learns per-user affinities across:
  1. Topics (auto-extracted from #hashtags, explicit story tags, and keyword matching)
  2. Creators (whose stories the user watches, likes, reacts to, or comments on)
  3. Media types (video vs image vs audio vs text)

Combines learned affinities with declared profile `user.interests`, engagement popularity,
freshness decay, unseen boost, and mild topic-diversity dampening.
"""

from __future__ import annotations

import math
import re
from datetime import datetime, timezone
from typing import Dict, List, Optional, Sequence, Tuple
from sqlalchemy.orm import Session

from . import models

HASHTAG_RE = re.compile(r"#([A-Za-z0-9_]{2,32})")

TOPIC_KEYWORDS: Dict[str, Tuple[str, ...]] = {
    "food": (
        "food", "cook", "cooking", "recipe", "jollof", "waakye", "pizza", "burger",
        "eat", "eating", "dinner", "lunch", "breakfast", "restaurant", "kitchen",
        "chef", "bake", "baking", "cake", "snack", "meal", "delicious", "tasty",
        "coffee", "tea", "drink", "pasta", "sushi", "chicken", "steak", "soup",
        "rice", "fries", "salad", "dessert", "foodie", "grill", "bbq", "streetfood",
    ),
    "music": (
        "music", "song", "beat", "beats", "guitar", "piano", "drums", "studio",
        "concert", "playlist", "album", "singer", "rap", "afrobeats", "hiphop",
        "jazz", "gospel", "violin", "bass", "dj", "remix", "lyrics", "band",
    ),
    "travel": (
        "travel", "trip", "flight", "beach", "vacation", "hotel", "airport",
        "explore", "adventure", "roadtrip", "mountain", "city", "island", "passport",
        "sunset", "ocean", "resort", "tour",
    ),
    "sports": (
        "sports", "football", "soccer", "basketball", "nba", "fifa", "goal",
        "match", "tennis", "cricket", "run", "running", "marathon", "stadium",
        "athlete", "boxing", "f1", "racing",
    ),
    "fitness": (
        "fitness", "gym", "workout", "training", "cardio", "weights", "yoga",
        "pilates", "protein", "gains", "abs", "pushups", "health", "wellness",
    ),
    "gaming": (
        "gaming", "game", "gamer", "ps5", "xbox", "nintendo", "pc", "esports",
        "fortnite", "valorant", "minecraft", "cod", "gta", "stream", "twitch",
    ),
    "tech": (
        "tech", "coding", "code", "developer", "programming", "ai", "software",
        "app", "startup", "iphone", "android", "laptop", "gadgets", "robotics",
        "python", "javascript", "design", "ui", "ux",
    ),
    "comedy": (
        "comedy", "funny", "meme", "memes", "laugh", "lol", "joke", "prank",
        "skit", "hilarious", "humor", "roast",
    ),
    "fashion": (
        "fashion", "outfit", "ootd", "style", "drip", "sneakers", "shoes",
        "dress", "streetwear", "makeup", "beauty", "skincare", "hair", "nails",
    ),
    "art": (
        "art", "drawing", "painting", "sketch", "illustration", "artist",
        "sculpture", "gallery", "creative", "craft", "pottery", "design",
    ),
    "movies": (
        "movie", "movies", "film", "cinema", "netflix", "series", "anime",
        "show", "trailer", "actor", "kdrama", "episode",
    ),
    "photography": (
        "photo", "photography", "camera", "lens", "portrait", "shot", "editing",
        "lightroom", "aesthetic", "cinematic",
    ),
    "pets": (
        "dog", "puppy", "cat", "kitten", "pet", "pets", "animal", "animals",
    ),
    "lifestyle": (
        "vibe", "vibes", "morning", "weekend", "chill", "mood", "vlog", "daily",
        "routine", "friends", "party", "celebrate", "birthday",
    ),
}

EVENT_WEIGHTS: Dict[str, float] = {
    "view": 0.6,
    "watch_complete": 3.5,
    "like": 5.0,
    "react": 4.0,
    "comment": 6.0,
    "poll_vote": 4.5,
    "skip": -1.5,
}


def normalize_tag(raw: str) -> str:
    cleaned = re.sub(r"[^a-z0-9_ -]", "", raw.strip().lower().lstrip("#"))
    cleaned = re.sub(r"\s+", " ", cleaned).strip()
    return cleaned[:32]


def extract_story_tags(
    text: Optional[str] = None,
    explicit_tags: Optional[Sequence[str]] = None,
    audio_title: Optional[str] = None,
    stickers: Optional[Sequence[dict]] = None,
) -> List[str]:
    """Extract normalized topic tags from explicit tags, #hashtags, stickers, and text keywords."""
    found: List[str] = []
    seen = set()

    def add(tag: str) -> None:
        norm = normalize_tag(tag)
        if norm and norm not in seen:
            seen.add(norm)
            found.append(norm)

    if explicit_tags:
        for t in explicit_tags:
            if isinstance(t, str):
                add(t)

    combined_parts = [text or "", audio_title or ""]
    if stickers:
        for st in stickers:
            if isinstance(st, dict):
                for key in ("question", "label", "text", "location"):
                    val = st.get(key)
                    if isinstance(val, str):
                        combined_parts.append(val)
                opts = st.get("options")
                if isinstance(opts, list):
                    for opt in opts:
                        if isinstance(opt, dict) and isinstance(opt.get("text"), str):
                            combined_parts.append(opt["text"])
                        elif isinstance(opt, str):
                            combined_parts.append(opt)

    combined = " ".join(combined_parts)

    for match in HASHTAG_RE.findall(combined):
        add(match)

    tokens = set(re.findall(r"[a-z0-9]+", combined.lower()))
    if tokens:
        for topic, keywords in TOPIC_KEYWORDS.items():
            if any(kw in tokens for kw in keywords):
                add(topic)

    return found[:12]


def get_or_create_interest_profile(
    db: Session,
    user: models.UserAccount,
) -> models.UserInterestProfile:
    profile = (
        db.query(models.UserInterestProfile)
        .filter(models.UserInterestProfile.user_id == user.id)
        .first()
    )
    if not profile:
        seed_topics: Dict[str, float] = {}
        for interest in (user.interests or []):
            if isinstance(interest, str):
                norm = normalize_tag(interest)
                if norm:
                    seed_topics[norm] = 3.0
        profile = models.UserInterestProfile(
            user_id=user.id,
            topic_weights=seed_topics,
            creator_weights={},
            media_type_weights={},
        )
        db.add(profile)
        db.commit()
        db.refresh(profile)
    return profile


def _clamp(val: float, low: float = -5.0, high: float = 50.0) -> float:
    return max(low, min(high, round(val, 3)))


def record_engagement(
    db: Session,
    user: models.UserAccount,
    story: models.StatusStory,
    event_type: str,
    watch_ms: int = 0,
) -> models.UserInterestProfile:
    """
    Record an engagement signal and update the user's real-time topic, creator,
    and media-type affinity weights.
    """
    tags = extract_story_tags(
        text=story.text,
        explicit_tags=story.tags if isinstance(story.tags, list) else [],
        audio_title=story.audio_title,
        stickers=story.stickers if isinstance(story.stickers, list) else [],
    )

    event = models.UserEngagementEvent(
        user_id=user.id,
        story_id=story.id,
        event_type=event_type,
        watch_ms=max(0, int(watch_ms or 0)),
        tags=tags,
    )
    db.add(event)

    profile = get_or_create_interest_profile(db, user)

    # Calculate signal strength
    if event_type == "view":
        if watch_ms >= 8000:
            delta = 3.0
        elif watch_ms >= 3500:
            delta = 1.8
        elif 0 < watch_ms < 1200:
            delta = -0.8  # quick swipe past
        else:
            delta = 0.7
    else:
        delta = EVENT_WEIGHTS.get(event_type, 0.5)

    # Gentle decay on existing weights so recent interests adapt quickly
    topic_weights: Dict[str, float] = {
        k: round(float(v) * 0.985, 3)
        for k, v in (profile.topic_weights or {}).items()
        if abs(float(v)) >= 0.05
    }
    creator_weights: Dict[str, float] = {
        k: round(float(v) * 0.99, 3)
        for k, v in (profile.creator_weights or {}).items()
        if abs(float(v)) >= 0.05
    }
    media_type_weights: Dict[str, float] = {
        k: round(float(v) * 0.99, 3)
        for k, v in (profile.media_type_weights or {}).items()
        if abs(float(v)) >= 0.05
    }

    # Update topic affinities
    for tag in tags:
        topic_weights[tag] = _clamp(topic_weights.get(tag, 0.0) + delta)

    # Update creator affinity (don't boost self)
    if story.user_id != user.id:
        creator_key = str(story.user_id)
        creator_weights[creator_key] = _clamp(creator_weights.get(creator_key, 0.0) + delta * 0.65)

    # Update media-type preference (e.g. prefers video vs image vs text)
    mtype = (story.media_type or "text").lower()
    media_type_weights[mtype] = _clamp(media_type_weights.get(mtype, 0.0) + delta * 0.45)

    profile.topic_weights = topic_weights
    profile.creator_weights = creator_weights
    profile.media_type_weights = media_type_weights
    profile.updated_at = datetime.now(timezone.utc)

    db.add(profile)
    db.commit()
    db.refresh(profile)
    return profile


def rank_stories_for_user(
    db: Session,
    user: models.UserAccount,
    stories: Sequence[models.StatusStory],
    contact_user_ids: set,
    mode: str = "for_you",
) -> List[Tuple[models.StatusStory, float, Optional[str]]]:
    """
    Score and rank stories for the user.
    Returns list of (story, score, recommendation_reason).
    """
    profile = get_or_create_interest_profile(db, user)
    topic_weights: Dict[str, float] = {
        normalize_tag(k): float(v) for k, v in (profile.topic_weights or {}).items()
    }
    # Merge declared profile interests as a steady baseline
    for interest in (user.interests or []):
        if isinstance(interest, str):
            norm = normalize_tag(interest)
            if norm:
                topic_weights[norm] = max(topic_weights.get(norm, 0.0), 2.5)

    creator_weights: Dict[str, float] = {
        str(k): float(v) for k, v in (profile.creator_weights or {}).items()
    }
    media_type_weights: Dict[str, float] = {
        str(k): float(v) for k, v in (profile.media_type_weights or {}).items()
    }

    now = datetime.now(timezone.utc)
    scored: List[Tuple[models.StatusStory, float, Optional[str], Optional[str]]] = []

    for s in stories:
        if mode in ("following", "followers") and s.user_id != user.id and str(s.user_id) not in contact_user_ids:
            continue

        tags = extract_story_tags(
            text=s.text,
            explicit_tags=s.tags if isinstance(s.tags, list) else [],
            audio_title=s.audio_title,
            stickers=s.stickers if isinstance(s.stickers, list) else [],
        )

        # 1. Topic affinity (primary driver for "watching food videos -> more food videos")
        topic_score = 0.0
        best_topic: Optional[str] = None
        best_topic_weight = 0.0
        for tag in tags:
            w = topic_weights.get(tag, 0.0)
            topic_score += w * 1.6
            if w > best_topic_weight:
                best_topic_weight = w
                best_topic = tag

        # 2. Creator affinity
        creator_score = creator_weights.get(str(s.user_id), 0.0) * 0.9
        is_contact = str(s.user_id) in contact_user_ids
        if is_contact:
            creator_score += 2.2

        # 3. Media type affinity (e.g. user watches videos a lot)
        mtype = (s.media_type or "text").lower()
        media_score = media_type_weights.get(mtype, 0.0) * 0.55
        if mtype == "video" and mode == "for_you":
            media_score += 1.0  # slight boost for rich video moments

        # 4. Engagement popularity
        reactions_total = sum(
            int(v) for v in (s.reactions or {}).values() if isinstance(v, (int, float))
        )
        popularity = math.log1p(
            len(s.likes) * 2.0
            + len(s.comments) * 3.0
            + reactions_total * 1.5
            + len(s.views) * 0.4
        ) * 1.4

        # 5. Freshness decay
        created = s.created_at or now
        if created.tzinfo is None:
            created = created.replace(tzinfo=timezone.utc)
        age_hours = max(0.0, (now - created).total_seconds() / 3600.0)
        recency = math.exp(-age_hours / 14.0) * 4.5

        # 6. Unseen boost
        is_viewed = any(v.viewer_id == user.id for v in s.views)
        unseen_boost = 0.0 if (is_viewed or s.user_id == user.id) else 3.2

        total_score = topic_score + creator_score + media_score + popularity + recency + unseen_boost

        # Pick human-readable recommendation reason
        reason: Optional[str] = None
        if best_topic and best_topic_weight >= 1.5:
            reason = f"Because you watch {best_topic.title()}"
        elif is_contact and not is_viewed:
            reason = "From your contacts"
        elif popularity >= 2.2:
            reason = "Popular now"
        elif mtype == "video":
            reason = "For you"

        scored.append((s, round(total_score, 3), reason, best_topic))

    # Sort descending by score, then apply mild diversity reordering so the feed
    # stays engaging while still strongly prioritizing the user's top topic
    scored.sort(key=lambda item: item[1], reverse=True)

    ordered: List[Tuple[models.StatusStory, float, Optional[str]]] = []
    remaining = list(scored)
    recent_topics: List[Optional[str]] = []

    while remaining:
        pick_idx = 0
        if len(recent_topics) >= 2 and recent_topics[-1] and recent_topics[-1] == recent_topics[-2]:
            # Look ahead up to 3 items for a different topic to avoid 3 identical topics back-to-back
            for idx in range(1, min(4, len(remaining))):
                if remaining[idx][3] != recent_topics[-1]:
                    pick_idx = idx
                    break
        story, score, reason, top_topic = remaining.pop(pick_idx)
        ordered.append((story, score, reason))
        recent_topics.append(top_topic)

    return ordered
