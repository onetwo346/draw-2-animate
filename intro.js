class IntroManager {
    constructor() {
        this.introScreen = document.getElementById('intro-screen');
        this.menuScreen = document.getElementById('menu-screen');
        this.confirmDialog = document.getElementById('confirm-dialog');
        
        this.setupEventListeners();
        this.checkSavedGame();
    }

    setupEventListeners() {
        // Enter button
        document.getElementById('enter-btn').addEventListener('click', () => {
            this.showMenu();
        });

        // New game button
        document.getElementById('new-game-btn').addEventListener('click', () => {
            if (this.hasSavedGame()) {
                this.showConfirmDialog();
            } else {
                this.startNewGame();
            }
        });

        // Load game button
        document.getElementById('load-game-btn').addEventListener('click', () => {
            this.loadGame();
        });

        // Back button
        document.getElementById('back-btn').addEventListener('click', () => {
            this.showIntro();
        });

        // Confirmation dialog
        document.getElementById('confirm-yes').addEventListener('click', () => {
            this.hideConfirmDialog();
            this.startNewGame();
        });

        document.getElementById('confirm-no').addEventListener('click', () => {
            this.hideConfirmDialog();
        });
    }

    showMenu() {
        this.introScreen.classList.remove('active');
        setTimeout(() => {
            this.menuScreen.classList.add('active');
        }, 500);
    }

    showIntro() {
        this.menuScreen.classList.remove('active');
        setTimeout(() => {
            this.introScreen.classList.add('active');
        }, 500);
    }

    showConfirmDialog() {
        this.confirmDialog.classList.add('active');
    }

    hideConfirmDialog() {
        this.confirmDialog.classList.remove('active');
    }

    checkSavedGame() {
        const savedGame = localStorage.getItem('forestGameSave');
        const loadBtn = document.getElementById('load-game-btn');
        const saveInfo = document.getElementById('save-info');

        if (savedGame) {
            try {
                const gameData = JSON.parse(savedGame);
                loadBtn.disabled = false;
                
                const date = new Date(gameData.timestamp);
                const dateStr = date.toLocaleDateString() + ' ' + date.toLocaleTimeString();
                
                saveInfo.textContent = `Saved: ${dateStr} | Crystals: ${gameData.score}/20`;
            } catch (e) {
                loadBtn.disabled = true;
                saveInfo.textContent = 'No saved game found';
            }
        } else {
            loadBtn.disabled = true;
            saveInfo.textContent = 'No saved game found';
        }
    }

    hasSavedGame() {
        return localStorage.getItem('forestGameSave') !== null;
    }

    startNewGame() {
        // Clear all game data
        localStorage.removeItem('forestGameSave');
        localStorage.removeItem('forestDrawings');
        
        // Redirect to main game
        window.location.href = 'index.html?mode=new';
    }

    loadGame() {
        // Redirect to main game with load flag
        window.location.href = 'index.html?mode=load';
    }
}

// Initialize when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new IntroManager();
});
