import logging
import os
import sys
import threading
import time

import strawberry
import uvicorn
import webview
from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import HTMLResponse
from strawberry.fastapi import GraphQLRouter
from typing import List, Optional

from .db import Game, Player, SessionLocal, Team, init_db
from .utils import APPLICATION_PATH, is_port_available, is_server_ready, resource_path
from .webview_api import Api


ASSET_DASHBOARD = os.path.join("assets", "game_dashboard_updated.html")


@strawberry.type
class PlayerType:
    id: int
    name: str
    number: int
    position: str
    bats: str
    throws: str
    team_id: int


@strawberry.type
class TeamType:
    id: int
    name: str
    players: List[PlayerType]


@strawberry.type
class GameType:
    id: int
    date: str
    home_score: int
    away_score: int
    home_team: Optional[TeamType]
    away_team: Optional[TeamType]
    game_log_json: str
    hit_chart_json: str


def get_teams():
    db = SessionLocal()
    try:
        return db.query(Team).all()
    finally:
        db.close()


def get_players(team_id: Optional[int] = None):
    db = SessionLocal()
    try:
        if team_id:
            return db.query(Player).filter(Player.team_id == team_id).all()
        return db.query(Player).all()
    finally:
        db.close()


def get_completed_games():
    db = SessionLocal()
    try:
        return db.query(Game).filter(Game.is_completed == True).order_by(Game.id.desc()).all()
    finally:
        db.close()


@strawberry.type
class Query:
    teams: List[TeamType] = strawberry.field(resolver=get_teams)
    players: List[PlayerType] = strawberry.field(resolver=get_players)
    completed_games: List[GameType] = strawberry.field(resolver=get_completed_games)


@strawberry.type
class Mutation:
    @strawberry.mutation
    def create_team(self, name: str) -> TeamType:
        db = SessionLocal()
        try:
            existing = db.query(Team).filter(Team.name == name).first()
            if existing:
                return existing
            new_team = Team(name=name)
            db.add(new_team)
            db.commit()
            db.refresh(new_team)
            return new_team
        finally:
            db.close()

    @strawberry.mutation
    def create_player(
        self,
        name: str,
        number: int,
        position: str,
        team_id: int,
        bats: str = "R",
        throws: str = "R",
    ) -> PlayerType:
        db = SessionLocal()
        try:
            new_player = Player(
                name=name,
                number=number,
                position=position,
                team_id=team_id,
                bats=bats,
                throws=throws,
            )
            db.add(new_player)
            db.commit()
            db.refresh(new_player)
            return new_player
        finally:
            db.close()

    @strawberry.mutation
    def delete_team(self, team_id: int) -> str:
        db = SessionLocal()
        try:
            team = db.query(Team).filter(Team.id == team_id).first()
            if team:
                db.delete(team)
                db.commit()
                return "Deleted"
            return "Not Found"
        finally:
            db.close()

    @strawberry.mutation
    def save_game(
        self,
        date: str,
        home_id: int,
        away_id: int,
        home_score: int,
        away_score: int,
        log_json: str,
        hit_json: str,
    ) -> str:
        db = SessionLocal()
        try:
            new_game = Game(
                date=date,
                home_team_id=home_id,
                away_team_id=away_id,
                home_score=home_score,
                away_score=away_score,
                is_completed=True,
                game_log_json=log_json,
                hit_chart_json=hit_json,
            )
            db.add(new_game)
            db.commit()
            return "Saved"
        finally:
            db.close()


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


@app.get("/", response_class=HTMLResponse)
async def read_root():
    file_path = resource_path(ASSET_DASHBOARD)
    with open(file_path, "r", encoding="utf-8") as f:
        return f.read()


def start_server():
    try:
        logging.info("Uvicorn server starting on http://127.0.0.1:8000")

        log_file_path = os.path.join(APPLICATION_PATH, "baseball_app.log")
        sys.stdout = open(log_file_path, "a", encoding="utf-8")
        sys.stderr = open(log_file_path, "a", encoding="utf-8")

        print(f"[DEBUG] Starting uvicorn at {time.strftime('%Y-%m-%d %H:%M:%S')}")
        print(f"[DEBUG] Python version: {sys.version}")
        print(f"[DEBUG] Working directory: {os.getcwd()}")
        print(f"[DEBUG] Application path: {APPLICATION_PATH}")

        uvicorn.run(app, host="127.0.0.1", port=8000, log_level="info")
    except Exception as e:
        logging.error("Server failed to start: %s", e)
        import traceback

        logging.error(traceback.format_exc())
        print(f"[ERROR] Server exception: {e}")
        print(traceback.format_exc())


def configure_logging() -> None:
    log_file = os.path.join(APPLICATION_PATH, "baseball_app.log")
    logging.basicConfig(
        level=logging.INFO,
        format="%(asctime)s - %(levelname)s - %(message)s",
        handlers=[logging.FileHandler(log_file), logging.StreamHandler()],
    )


def ensure_dashboard_asset() -> None:
    html_path = resource_path(ASSET_DASHBOARD)
    if not os.path.exists(html_path):
        error_msg = (
            f"HTML file not found at: {html_path}\n\n"
            "Make sure assets/game_dashboard_updated.html is included in the build."
        )
        logging.error(error_msg)
        import tkinter as tk
        from tkinter import messagebox

        root = tk.Tk()
        root.withdraw()
        messagebox.showerror("File Not Found", error_msg)
        root.destroy()
        sys.exit(1)
    else:
        logging.info("HTML file found at: %s", html_path)


def launch_webview(server_url: str) -> None:
    api = Api()
    logging.info("App data storage: %s", api.data_dir)

    import platform

    is_mac = platform.system() == "Darwin"

    window = webview.create_window(
        "Baseball Scorekeeper",
        server_url,
        width=1500,
        height=950,
        js_api=api,
        on_top=False,
        confirm_close=False,
    )

    if is_mac:
        def on_shown():
            logging.info("Window shown event - activating window")
            try:
                import AppKit

                app = AppKit.NSApplication.sharedApplication()
                app.activateIgnoringOtherApps_(True)
                logging.info("Window activated using AppKit")
            except ImportError:
                logging.warning("AppKit not available - window may not auto-focus")
            except Exception as e:
                logging.warning("Could not activate window: %s", e)

        window.events.shown += on_shown
        logging.info("macOS window activation handler registered")

    if is_mac:
        logging.info("Starting webview with Cocoa GUI (macOS)")
        webview.start(gui="cocoa")
    else:
        logging.info("Starting webview")
        webview.start()


def main() -> None:
    configure_logging()

    try:
        logging.info("Starting Baseball Scorekeeper...")

        init_db()
        ensure_dashboard_asset()

        if not is_port_available(8000):
            error_msg = "Port 8000 is already in use. Please close any other instances of the app."
            logging.error(error_msg)
            import tkinter as tk
            from tkinter import messagebox

            root = tk.Tk()
            root.withdraw()
            messagebox.showerror("Port Conflict", error_msg)
            root.destroy()
            sys.exit(1)

        logging.info("Starting FastAPI server...")
        t = threading.Thread(target=start_server)
        t.daemon = True
        t.start()

        server_url = "http://127.0.0.1:8000"
        logging.info("Waiting for server at %s...", server_url)

        if is_server_ready(server_url):
            logging.info("Server ready! Opening window...")
            try:
                launch_webview(server_url)
                logging.info("Application closed normally")
            except Exception as e:
                logging.error("Error creating/starting webview window: %s", e)
                import traceback

                logging.error(traceback.format_exc())

                import tkinter as tk
                from tkinter import messagebox

                root = tk.Tk()
                root.withdraw()
                messagebox.showerror(
                    "Error",
                    f"Failed to open window:\n\n{str(e)}\n\nCheck baseball_app.log for details",
                )
                root.destroy()
        else:
            error_msg = "Server failed to start within 3 seconds!"
            logging.error(error_msg)

            import tkinter as tk
            from tkinter import messagebox

            root = tk.Tk()
            root.withdraw()
            messagebox.showerror("Error", f"{error_msg}\n\nCheck baseball_app.log for details")
            root.destroy()
            sys.exit(1)

    except Exception as e:
        logging.error("Fatal error: %s", e)
        import traceback

        logging.error(traceback.format_exc())

        try:
            import tkinter as tk
            from tkinter import messagebox

            root = tk.Tk()
            root.withdraw()
            messagebox.showerror(
                "Fatal Error",
                f"Application failed to start:\n\n{str(e)}\n\nCheck baseball_app.log for details",
            )
            root.destroy()
        except Exception:
            pass

        sys.exit(1)


if __name__ == "__main__":
    main()
