import strawberry
from fastapi import FastAPI
from fastapi.responses import HTMLResponse
from strawberry.fastapi import GraphQLRouter
from sqlalchemy import create_engine, Column, Integer, String, Boolean, ForeignKey, Date, Text
from sqlalchemy.orm import sessionmaker, declarative_base, relationship
from typing import List, Optional
from datetime import date, datetime
from fastapi.middleware.cors import CORSMiddleware
import json

# --- DATABASE SETUP ---
DATABASE_URL = "sqlite:///./baseball_stats.db"
engine = create_engine(DATABASE_URL, connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)
Base = declarative_base()


# --- SQLALCHEMY MODELS ---

class Team(Base):
    __tablename__ = "teams"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, unique=True)
    players = relationship("Player", back_populates="team", cascade="all, delete-orphan")


class Player(Base):
    __tablename__ = "players"
    id = Column(Integer, primary_key=True, index=True)
    name = Column(String)
    number = Column(Integer)
    position = Column(String)

    # NEW FIELDS
    bats = Column(String, default="R")  # R, L, S
    throws = Column(String, default="R")  # R, L
    is_active = Column(Boolean, default=True)
    injury_status = Column(String, default="Healthy")  # Healthy, Day-to-Day, IL-10, etc.

    team_id = Column(Integer, ForeignKey("teams.id"))
    team = relationship("Team", back_populates="players")


class Game(Base):
    __tablename__ = "games"
    id = Column(Integer, primary_key=True, index=True)
    date = Column(Date)
    home_team_id = Column(Integer, ForeignKey("teams.id"))
    away_team_id = Column(Integer, ForeignKey("teams.id"))
    home_score = Column(Integer, default=0)
    away_score = Column(Integer, default=0)
    is_completed = Column(Boolean, default=False)
    game_log_json = Column(Text, default="[]")
    current_bases_json = Column(Text, default="{}")

    home_team = relationship("Team", foreign_keys=[home_team_id])
    away_team = relationship("Team", foreign_keys=[away_team_id])


Base.metadata.create_all(bind=engine)


# --- STRAWBERRY GRAPHQL TYPES ---

@strawberry.type
class PlayerType:
    id: int
    name: str
    number: int
    position: str
    team_id: int
    # New Fields exposed to API
    bats: str
    throws: str
    is_active: bool
    injury_status: str


@strawberry.type
class TeamType:
    id: int
    name: str
    players: List[PlayerType]


@strawberry.type
class GameType:
    id: int
    date: date
    home_score: int
    away_score: int
    is_completed: bool
    game_log_json: str
    home_team: Optional[TeamType]
    away_team: Optional[TeamType]


# --- QUERY RESOLVERS ---

def get_teams():
    db = SessionLocal()
    teams = db.query(Team).all()
    return teams


def get_players(team_id: Optional[int] = None):
    db = SessionLocal()
    if team_id:
        return db.query(Player).filter(Player.team_id == team_id).all()
    return db.query(Player).all()


def get_completed_games():
    db = SessionLocal()
    return db.query(Game).filter(Game.is_completed == True).all()


@strawberry.type
class Query:
    teams: List[TeamType] = strawberry.field(resolver=get_teams)
    players: List[PlayerType] = strawberry.field(resolver=get_players)
    completed_games: List[GameType] = strawberry.field(resolver=get_completed_games)


# --- MUTATIONS ---

@strawberry.type
class Mutation:
    # 1. Create a New Team
    @strawberry.mutation
    def create_team(self, name: str) -> TeamType:
        db = SessionLocal()
        existing = db.query(Team).filter(Team.name == name).first()
        if existing:
            return existing

        new_team = Team(name=name)
        db.add(new_team)
        db.commit()
        db.refresh(new_team)
        return new_team

    # 2. Add Player to Team (UPDATED)
    @strawberry.mutation
    def create_player(self, name: str, number: int, position: str, team_id: int,
                      bats: str = "R", throws: str = "R", is_active: bool = True,
                      injury_status: str = "Healthy") -> PlayerType:
        db = SessionLocal()
        new_player = Player(
            name=name,
            number=number,
            position=position,
            team_id=team_id,
            bats=bats,
            throws=throws,
            is_active=is_active,
            injury_status=injury_status
        )
        db.add(new_player)
        db.commit()
        db.refresh(new_player)
        return new_player

    # 3. Create Game
    @strawberry.mutation
    def create_game(self, home_team_id: int, away_team_id: int, date_str: str) -> int:
        db = SessionLocal()
        game_date = datetime.strptime(date_str, "%Y-%m-%d").date()
        new_game = Game(home_team_id=home_team_id, away_team_id=away_team_id, date=game_date)
        db.add(new_game)
        db.commit()
        db.refresh(new_game)
        return new_game.id

    # 4. End/Save Game
    @strawberry.mutation
    def end_game(self, game_id: int, home_score: int, away_score: int, log_json: str, bases_json: str) -> str:
        db = SessionLocal()
        game = db.query(Game).filter(Game.id == game_id).first()
        if not game:
            return "Error: Game not found"

        game.home_score = home_score
        game.away_score = away_score
        game.game_log_json = log_json
        game.current_bases_json = bases_json
        game.is_completed = True

        db.commit()
        return "Game Saved Successfully"

    # 5. Delete Team
    @strawberry.mutation
    def delete_team(self, team_id: int) -> str:
        db = SessionLocal()
        team = db.query(Team).filter(Team.id == team_id).first()
        if not team:
            return "Team not found"

        db.delete(team)
        db.commit()
        return "Team deleted successfully"

    # 6. Bulk Create Players (NEW - For CSV Import)
    @strawberry.mutation
    def bulk_create_players(self, team_id: int, players_json: str) -> List[PlayerType]:
        db = SessionLocal()
        try:
            player_list = json.loads(players_json)
            created_players = []

            for p in player_list:
                # Default values if missing in CSV JSON
                new_player = Player(
                    name=p['name'],
                    number=p['number'],
                    position=p['position'],
                    team_id=team_id,
                    bats=p.get('bats', 'R'),
                    throws=p.get('throws', 'R'),
                    is_active=True,
                    injury_status="Healthy"
                )
                db.add(new_player)
                created_players.append(new_player)

            db.commit()
            for p in created_players: db.refresh(p)
            return created_players
        except Exception as e:
            db.rollback()
            print(f"Error importing: {e}")
            return []


# --- API APP ---
schema = strawberry.Schema(query=Query, mutation=Mutation)
app = FastAPI()

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

graphql_app = GraphQLRouter(schema)
app.include_router(graphql_app, prefix="/graphql")


# --- ROUTES ---
@app.get("/", response_class=HTMLResponse)
async def read_root():
    with open("assets/game_dashboard_updated.html", "r", encoding="utf-8") as f:
        return f.read()


@app.get("/workout_performance", response_class=HTMLResponse)
async def read_perf():
    # Make sure your file is named performance.html or updated here
    try:
        with open("html_files/lift_frontend.html", "r", encoding="utf-8") as f:
            return f.read()
    except FileNotFoundError:
        return "<h1>Page Not Found</h1>"


if __name__ == "__main__":
    import uvicorn

    uvicorn.run(app, host="127.0.0.1", port=8000)
