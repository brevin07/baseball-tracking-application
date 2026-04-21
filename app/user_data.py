from sqlalchemy import Column, ForeignKey, Integer, String, Text
from sqlalchemy.orm import declarative_base, relationship


UserDataBase = declarative_base()


class LocalTeam(UserDataBase):
    __tablename__ = "local_teams"
    id = Column(Integer, primary_key=True)
    name = Column(String, unique=True, nullable=False)
    players = relationship("LocalPlayer", back_populates="team", cascade="all, delete-orphan")


class LocalPlayer(UserDataBase):
    __tablename__ = "local_players"
    id = Column(Integer, primary_key=True)
    team_id = Column(Integer, ForeignKey("local_teams.id"), nullable=False)
    name = Column(String, nullable=False)
    number = Column(Integer, nullable=False)
    position = Column(String, default="P")
    bats = Column(String, default="R")
    throws = Column(String, default="R")
    team = relationship("LocalTeam", back_populates="players")


class PlayerHistoricalPlay(UserDataBase):
    __tablename__ = "player_historical_plays"
    id = Column(Integer, primary_key=True)
    player_key = Column(String, nullable=False)
    pitch = Column(Integer)
    zone = Column(String)
    result = Column(String)
    outcome = Column(String)
    hittype = Column(String)
    notes = Column(String)
    timestamp = Column(Integer)


class PlayerHistoricalHit(UserDataBase):
    __tablename__ = "player_historical_hits"
    id = Column(Integer, primary_key=True)
    player_key = Column(String, nullable=False)
    x = Column(Integer, nullable=False)
    y = Column(Integer, nullable=False)
    outcome = Column(String)
    hit_type = Column(String)
    timestamp = Column(Integer)


class LocalGame(UserDataBase):
    __tablename__ = "local_games"
    id = Column(Integer, primary_key=True)
    game_id = Column(String, unique=True)
    date = Column(String)
    home_team_name = Column(String)
    away_team_name = Column(String)
    home_score = Column(Integer)
    away_score = Column(Integer)
    game_log_json = Column(Text)
