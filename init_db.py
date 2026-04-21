import sqlite3
import random
import os

DB_FILE = "baseball_stats.db"

# Updated Schema with new Player fields
SCHEMA_SQL = """
PRAGMA foreign_keys = OFF;
DROP TABLE IF EXISTS games;
DROP TABLE IF EXISTS players;
DROP TABLE IF EXISTS teams;
PRAGMA foreign_keys = ON;

CREATE TABLE teams (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(100) NOT NULL UNIQUE
);

CREATE TABLE players (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name VARCHAR(255) NOT NULL,
    number INTEGER NOT NULL,
    position VARCHAR(50),
    team_id INTEGER,
    bats VARCHAR(10) DEFAULT 'R',
    throws VARCHAR(10) DEFAULT 'R',
    is_active BOOLEAN DEFAULT 1,
    injury_status VARCHAR(100) DEFAULT 'Healthy',
    FOREIGN KEY (team_id) REFERENCES teams(id) ON DELETE CASCADE
);

CREATE TABLE games (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    date DATE NOT NULL,
    home_team_id INTEGER,
    away_team_id INTEGER,
    home_score INTEGER DEFAULT 0,
    away_score INTEGER DEFAULT 0,
    is_completed BOOLEAN DEFAULT 0,
    game_log_json TEXT,
    current_bases_json TEXT,
    FOREIGN KEY (home_team_id) REFERENCES teams(id),
    FOREIGN KEY (away_team_id) REFERENCES teams(id)
);
"""

DB_TEAMS = ["Simpson", "Hope", "CSU San Marcos", "Westcliff", "La Sierra", "Bushnell", "Bethesda"]
POSITIONS = ["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"]
FIRST_NAMES = ["James", "John", "Robert", "Michael", "William", "David", "Richard", "Joseph", "Thomas", "Charles",
               "Christopher", "Daniel", "Matthew", "Anthony", "Donald", "Mark", "Paul", "Steven", "Andrew", "Kenneth",
               "George", "Joshua", "Kevin", "Brian", "Edward", "Ronald", "Timothy", "Jason", "Jeffrey", "Ryan", "Jacob",
               "Gary", "Nicholas", "Eric", "Jonathan", "Stephen", "Larry", "Justin", "Scott", "Brandon", "Frank",
               "Benjamin", "Gregory", "Samuel", "Raymond", "Patrick", "Alexander", "Jack", "Dennis", "Jerry", "Tyler",
               "Aaron", "Jose", "Henry", "Adam", "Douglas", "Nathan", "Peter", "Zachary", "Kyle", "Walter", "Harold",
               "Jeremy", "Ethan", "Carl", "Keith", "Roger", "Gerald", "Christian", "Terry", "Sean", "Arthur", "Austin",
               "Noah", "Lawrence", "Jesse", "Joe", "Bryan", "Billy", "Jordan", "Albert", "Dylan", "Bruce", "Willie",
               "Gabriel", "Alan", "Juan", "Logan", "Wayne", "Ralph", "Roy", "Eugene", "Randy", "Vincent", "Russell",
               "Louis", "Philip", "Bobby", "Johnny", "Bradley"]
LAST_NAMES = ["Smith", "Johnson", "Williams", "Brown", "Jones", "Garcia", "Miller", "Davis", "Rodriguez", "Martinez",
              "Hernandez", "Lopez", "Gonzalez", "Wilson", "Anderson", "Thomas", "Taylor", "Moore", "Jackson", "Martin",
              "Lee", "Perez", "Thompson", "White", "Harris", "Sanchez", "Clark", "Ramirez", "Lewis", "Robinson",
              "Walker", "Young", "Allen", "King", "Wright", "Scott", "Torres", "Nguyen", "Hill", "Flores", "Green",
              "Adams", "Nelson", "Baker", "Hall", "Rivera", "Campbell", "Mitchell", "Carter", "Roberts"]


def init_database():
    print(f"--- Initializing {DB_FILE} ---")
    if os.path.exists(DB_FILE):
        os.remove(DB_FILE)

    conn = sqlite3.connect(DB_FILE)
    cursor = conn.cursor()

    # Enable foreign keys for this connection
    cursor.execute("PRAGMA foreign_keys = ON;")
    cursor.executescript(SCHEMA_SQL)

    print("Creating Teams & Players...")
    for team_name in DB_TEAMS:
        try:
            cursor.execute("INSERT INTO teams (name) VALUES (?)", (team_name,))
            team_id = cursor.lastrowid

            used_numbers = set()
            # Create ~20 players per team
            for _ in range(20):
                f_name = random.choice(FIRST_NAMES)
                l_name = random.choice(LAST_NAMES)
                name = f"{f_name} {l_name}"

                num = random.randint(0, 99)
                while num in used_numbers:
                    num = random.randint(0, 99)
                used_numbers.add(num)

                pos = random.choice(POSITIONS)
                if random.random() < 0.4: pos = "P"  # Higher chance for pitchers

                # New Random Data
                bats = random.choice(["R", "L", "S"])
                throws = random.choice(["R", "L"])
                is_active = True
                injury = "Healthy"

                # Small chance of being injured/inactive
                if random.random() < 0.1:
                    is_active = False
                    injury = random.choice(["Day-to-Day", "10-Day IL", "60-Day IL"])

                cursor.execute("""
                    INSERT INTO players (name, number, position, team_id, bats, throws, is_active, injury_status) 
                    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
                """, (name, num, pos, team_id, bats, throws, is_active, injury))

        except sqlite3.IntegrityError:
            print(f"Skipping duplicate team: {team_name}")

    conn.commit()
    conn.close()
    print("Database initialized successfully.")


if __name__ == "__main__":
    init_database()