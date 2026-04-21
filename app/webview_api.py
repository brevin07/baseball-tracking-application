import logging
import os

from sqlalchemy import create_engine
from sqlalchemy.orm import joinedload, sessionmaker
from sqlalchemy.pool import NullPool

from .user_data import (
    LocalGame,
    LocalPlayer,
    LocalTeam,
    PlayerHistoricalHit,
    PlayerHistoricalPlay,
    UserDataBase,
)
from .utils import APPLICATION_PATH


class Api:
    """API accessible from JavaScript via window.pywebview.api"""

    def __init__(self) -> None:
        self.data_dir = os.path.join(APPLICATION_PATH, "app_data")
        os.makedirs(self.data_dir, exist_ok=True)

        self.user_db_path = os.path.join(self.data_dir, "user_data.db")
        self.user_engine = create_engine(f"sqlite:///{self.user_db_path}", poolclass=NullPool)
        UserDataBase.metadata.create_all(self.user_engine)
        self.UserSession = sessionmaker(bind=self.user_engine)

        logging.info("User database initialized at: %s", self.user_db_path)

    def save_file(self, filename, content):
        """Save a file to the user's Downloads folder"""
        try:
            downloads_folder = os.path.join(os.path.expanduser("~"), "Downloads")
            filepath = os.path.join(downloads_folder, filename)

            with open(filepath, "w", encoding="utf-8") as f:
                f.write(content)

            return {"success": True, "path": filepath}
        except Exception as e:
            return {"success": False, "error": str(e)}

    def save_local_teams(self, teams_data):
        try:
            session = self.UserSession()
            logging.info("Saving %s teams to database", len(teams_data))

            session.query(LocalTeam).delete()

            for team_name, players in teams_data.items():
                team = LocalTeam(name=team_name)
                session.add(team)
                session.flush()

                for player_data in players:
                    player = LocalPlayer(
                        team_id=team.id,
                        name=player_data.get("name"),
                        number=player_data.get("number"),
                        position=player_data.get("position", "P"),
                        bats=player_data.get("bats", "R"),
                        throws=player_data.get("throws", "R"),
                    )
                    session.add(player)

            session.commit()
            logging.info("Local teams saved to database")
            return {"success": True}
        except Exception as e:
            session.rollback()
            logging.error("Error saving local teams: %s", e)
            return {"success": False, "error": str(e)}
        finally:
            session.close()

    def load_local_teams(self):
        try:
            session = self.UserSession()
            teams = session.query(LocalTeam).options(joinedload(LocalTeam.players)).all()

            teams_data = {}
            for team in teams:
                teams_data[team.name] = [
                    {
                        "id": f"local_{team.name}_{player.id}",
                        "name": player.name,
                        "number": player.number,
                        "position": player.position,
                        "bats": player.bats,
                        "throws": player.throws,
                        "teamId": f"local_{team.name}",
                    }
                    for player in team.players
                ]

            logging.info(
                "Loaded %s teams with %s total players",
                len(teams_data),
                sum(len(players) for players in teams_data.values()),
            )

            session.close()
            return {"success": True, "data": teams_data}
        except Exception as e:
            logging.error("Error loading local teams: %s", e)
            return {"success": False, "error": str(e), "data": None}

    def save_player_historical_data(self, player_data):
        try:
            session = self.UserSession()
            logging.info("Saving historical data for %s players", len(player_data))

            session.query(PlayerHistoricalPlay).delete()
            session.query(PlayerHistoricalHit).delete()

            for player_key, data in player_data.items():
                for play in data.get("plays", []):
                    play_record = PlayerHistoricalPlay(
                        player_key=player_key,
                        pitch=play.get("pitch"),
                        zone=play.get("zone"),
                        result=play.get("result"),
                        outcome=play.get("outcome"),
                        hittype=play.get("hittype"),
                        notes=play.get("notes"),
                        timestamp=play.get("timestamp"),
                    )
                    session.add(play_record)

                for hit in data.get("hits", []):
                    hit_record = PlayerHistoricalHit(
                        player_key=player_key,
                        x=hit.get("x"),
                        y=hit.get("y"),
                        outcome=hit.get("outcome"),
                        hit_type=hit.get("hitType"),
                        timestamp=hit.get("timestamp"),
                    )
                    session.add(hit_record)

            session.commit()
            logging.info("Player historical data saved to database")
            return {"success": True}
        except Exception as e:
            session.rollback()
            logging.error("Error saving player historical data: %s", e)
            return {"success": False, "error": str(e)}
        finally:
            session.close()

    def load_player_historical_data(self):
        try:
            session = self.UserSession()

            player_data = {}

            plays = session.query(PlayerHistoricalPlay).all()
            hits = session.query(PlayerHistoricalHit).all()

            for play in plays:
                if play.player_key not in player_data:
                    player_data[play.player_key] = {"plays": [], "hits": []}
                player_data[play.player_key]["plays"].append(
                    {
                        "pitch": play.pitch,
                        "zone": play.zone,
                        "result": play.result,
                        "outcome": play.outcome,
                        "hittype": play.hittype,
                        "notes": play.notes,
                        "timestamp": play.timestamp,
                    }
                )

            for hit in hits:
                if hit.player_key not in player_data:
                    player_data[hit.player_key] = {"plays": [], "hits": []}
                player_data[hit.player_key]["hits"].append(
                    {
                        "x": hit.x,
                        "y": hit.y,
                        "outcome": hit.outcome,
                        "hitType": hit.hit_type,
                        "timestamp": hit.timestamp,
                    }
                )

            logging.info("Loaded historical data for %s players", len(player_data))
            session.close()
            return {"success": True, "data": player_data}
        except Exception as e:
            logging.error("Error loading player historical data: %s", e)
            return {"success": False, "error": str(e), "data": None}

    def save_local_games(self, games_data):
        try:
            session = self.UserSession()
            logging.info("Saving %s games to database", len(games_data))

            session.query(LocalGame).delete()

            for game in games_data:
                game_record = LocalGame(
                    game_id=game.get("id"),
                    date=game.get("date"),
                    home_team_name=game.get("homeTeam", {}).get("name"),
                    away_team_name=game.get("awayTeam", {}).get("name"),
                    home_score=game.get("homeScore"),
                    away_score=game.get("awayScore"),
                    game_log_json=game.get("gameLogJson"),
                )
                session.add(game_record)

            session.commit()
            logging.info("Local games saved to database")
            return {"success": True}
        except Exception as e:
            session.rollback()
            logging.error("Error saving local games: %s", e)
            return {"success": False, "error": str(e)}
        finally:
            session.close()

    def load_local_games(self):
        try:
            session = self.UserSession()
            games = session.query(LocalGame).all()

            games_data = [
                {
                    "id": game.game_id,
                    "date": game.date,
                    "homeTeam": {"name": game.home_team_name},
                    "awayTeam": {"name": game.away_team_name},
                    "homeScore": game.home_score,
                    "awayScore": game.away_score,
                    "gameLogJson": game.game_log_json,
                }
                for game in games
            ]

            logging.info("Loaded %s games from database", len(games_data))
            session.close()
            return {"success": True, "data": games_data}
        except Exception as e:
            logging.error("Error loading local games: %s", e)
            return {"success": False, "error": str(e), "data": None}

    def get_storage_info(self):
        try:
            session = self.UserSession()
            team_count = session.query(LocalTeam).count()
            player_count = session.query(LocalPlayer).count()
            game_count = session.query(LocalGame).count()
            session.close()

            logging.info("Storage info: %s teams, %s players, %s games", team_count, player_count, game_count)
            return {
                "success": True,
                "storage_path": self.user_db_path,
                "team_count": team_count,
                "player_count": player_count,
                "game_count": game_count,
            }
        except Exception as e:
            logging.error("Error getting storage info: %s", e)
            return {"success": False, "error": str(e)}

    def test_database_direct(self):
        try:
            session = self.UserSession()

            teams = session.query(LocalTeam).options(joinedload(LocalTeam.players)).all()

            result = {"team_count": len(teams), "teams": []}
            for team in teams:
                team_info = {
                    "id": team.id,
                    "name": team.name,
                    "player_count": len(team.players),
                    "sample_players": [
                        {
                            "id": p.id,
                            "name": p.name,
                            "number": p.number,
                            "position": p.position,
                        }
                        for p in team.players[:3]
                    ],
                }
                result["teams"].append(team_info)

            session.close()

            logging.info("Test database query: %s", result)
            return {"success": True, "data": result}
        except Exception as e:
            logging.error("Test database error: %s", e)
            import traceback

            logging.error(traceback.format_exc())
            return {"success": False, "error": str(e)}
