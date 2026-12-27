"""Genie AI conversational web agent routes."""

from __future__ import annotations

from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.orm import Session

from app.agent.planner import list_user_conversations, get_user_conversation, run_genie_turn
from app.database import get_db
from app.deps import get_current_user
from app.models import User
from app.schemas import GenieChatRequest, GenieChatResponse

router = APIRouter(prefix="/api/genie", tags=["genie"])


@router.post("/chat", response_model=GenieChatResponse)
def chat(
    payload: GenieChatRequest,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    return run_genie_turn(
        db,
        user,
        payload.message,
        conversation_id=payload.conversation_id,
    )


@router.get("/conversations")
def list_conversations(
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[dict]:
    return list_user_conversations(db, user.id)


@router.get("/conversations/{conversation_id}")
def get_conversation(
    conversation_id: str,
    user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    conv = get_user_conversation(db, user.id, conversation_id)
    if conv is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Conversation not found.",
        )
    return conv
