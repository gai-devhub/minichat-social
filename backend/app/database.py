import os
from sqlalchemy import create_engine
from sqlalchemy.orm import DeclarativeBase, sessionmaker

SQLALCHEMY_DATABASE_URL = os.getenv(
    "DATABASE_URL",
    "postgresql+psycopg2://postgres@127.0.0.1:5432/minichatDB",
)
if SQLALCHEMY_DATABASE_URL.startswith("postgresql://"):
    SQLALCHEMY_DATABASE_URL = SQLALCHEMY_DATABASE_URL.replace(
        "postgresql://", "postgresql+psycopg2://", 1
    )

DB_POOL_SIZE = int(os.getenv("DB_POOL_SIZE", "40"))
DB_MAX_OVERFLOW = int(os.getenv("DB_MAX_OVERFLOW", "60"))
DB_POOL_TIMEOUT = int(os.getenv("DB_POOL_TIMEOUT", "10"))

engine = create_engine(
    SQLALCHEMY_DATABASE_URL,
    pool_size=DB_POOL_SIZE,
    max_overflow=DB_MAX_OVERFLOW,
    pool_timeout=DB_POOL_TIMEOUT,
    pool_pre_ping=True,
    pool_recycle=1800,
    connect_args={"connect_timeout": 5},
)
SQLALCHEMY_READ_DATABASE_URL = os.getenv("DATABASE_READ_URL", "").strip()
if SQLALCHEMY_READ_DATABASE_URL.startswith("postgresql://"):
    SQLALCHEMY_READ_DATABASE_URL = SQLALCHEMY_READ_DATABASE_URL.replace(
        "postgresql://", "postgresql+psycopg2://", 1
    )

read_engine = (
    create_engine(
        SQLALCHEMY_READ_DATABASE_URL,
        pool_size=DB_POOL_SIZE,
        max_overflow=DB_MAX_OVERFLOW,
        pool_timeout=DB_POOL_TIMEOUT,
        pool_pre_ping=True,
        pool_recycle=1800,
        connect_args={"connect_timeout": 5},
    )
    if SQLALCHEMY_READ_DATABASE_URL
    else engine
)

SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
ReadSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=read_engine)


class Base(DeclarativeBase):
    pass


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


def get_read_db():
    """Routes read-heavy feed/history queries to a PostgreSQL read replica when DATABASE_READ_URL is set."""
    db = ReadSessionLocal()
    try:
        yield db
    finally:
        db.close()
