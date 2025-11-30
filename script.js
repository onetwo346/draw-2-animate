class DrawAnimateForest {
    constructor() {
        this.init();
        this.setupDrawingCanvas();
        this.setupForestScene();
        this.setupEventListeners();
        this.animatedObjects = [];
        this.animationPaused = false;
        this.portalMesh = null;
        this.lastDrawingTexture = null;
        this.avatar = null;
        this.drawings = []; // Array to hold multiple drawings
        this.selectedDrawing = null;
        this.isDragging = false;
        this.dragPlane = null;
        this.exploreMode = false;
        this.animatedMode = false;
        this.keys = {};
        this.cameraAngle = 0;
        this.collectibles = [];
        this.score = 0;
        this.dayNightCycle = 0;
        this.useRealTime = true; // Use real-world time for day/night
        this.undoStack = []; // Undo history
        this.redoStack = []; // Redo history
        this.isErasing = false; // Track eraser mode
        this.zoomLevel = 1.0; // Camera zoom level
        this.targetZoom = 1.0; // Target zoom for smooth transitions
        this.enableTrails = false; // Disable pixie/trail effects globally
        this.raycaster = new THREE.Raycaster();
        this.mouseNDC = new THREE.Vector2();
        this.createCollectibles();
        this.checkGameMode(); // Check if loading saved game
        this.setupChatbot();
        this.animate();
        
        // Hide loading screen after initialization
        setTimeout(() => {
            const loadingScreen = document.getElementById('loading-screen');
            if (loadingScreen) {
                loadingScreen.classList.add('hidden');
                setTimeout(() => {
                    loadingScreen.style.display = 'none';
                }, 500);
            }
        }, 1000);
    }

    init() {
        // Get canvas elements
        this.drawingCanvas = document.getElementById('drawing-canvas');
        this.drawingCtx = this.drawingCanvas.getContext('2d');
        this.forestCanvas = document.getElementById('forest-canvas');
        
        // Drawing state
        this.isDrawing = false;
        this.currentColor = '#ff6b6b';
        this.currentBrushSize = 5;
        
        // Set canvas sizes
        this.resizeCanvases();
        window.addEventListener('resize', () => this.resizeCanvases());
    }

    resizeCanvases() {
        // Drawing canvas
        const drawingRect = this.drawingCanvas.getBoundingClientRect();
        this.drawingCanvas.width = drawingRect.width;
        this.drawingCanvas.height = drawingRect.height;
        
        // Save initial blank state for undo
        if (this.undoStack && this.undoStack.length === 0) {
            this.saveDrawingState();
        }
        
        // Forest canvas
        const forestRect = this.forestCanvas.getBoundingClientRect();
        this.forestCanvas.width = forestRect.width;
        this.forestCanvas.height = forestRect.height;
        
        if (this.renderer) {
            this.renderer.setSize(forestRect.width, forestRect.height);
            this.camera.aspect = forestRect.width / forestRect.height;
            this.camera.updateProjectionMatrix();
        }
    }

    setupDrawingCanvas() {
        this.drawingCtx.lineCap = 'round';
        this.drawingCtx.lineJoin = 'round';
        
        // Mouse events
        this.drawingCanvas.addEventListener('mousedown', (e) => this.startDrawing(e));
        this.drawingCanvas.addEventListener('mousemove', (e) => this.draw(e));
        this.drawingCanvas.addEventListener('mouseup', () => this.stopDrawing());
        this.drawingCanvas.addEventListener('mouseout', () => this.stopDrawing());
        
        // Touch events for mobile
        this.drawingCanvas.addEventListener('touchstart', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const mouseEvent = new MouseEvent('mousedown', {
                clientX: touch.clientX,
                clientY: touch.clientY
            });
            this.drawingCanvas.dispatchEvent(mouseEvent);
        });
        
        this.drawingCanvas.addEventListener('touchmove', (e) => {
            e.preventDefault();
            const touch = e.touches[0];
            const mouseEvent = new MouseEvent('mousemove', {
                clientX: touch.clientX,
                clientY: touch.clientY
            });
            this.drawingCanvas.dispatchEvent(mouseEvent);
        });
        
        this.drawingCanvas.addEventListener('touchend', (e) => {
            e.preventDefault();
            const mouseEvent = new MouseEvent('mouseup', {});
            this.drawingCanvas.dispatchEvent(mouseEvent);
        });
    }

    setupForestScene() {
        // Create Three.js scene
        this.scene = new THREE.Scene();
        this.scene.background = new THREE.Color(0x7aa3c8); // Sky base (will be animated)
        
        // Add exponential fog for more realistic atmospheric depth
        this.scene.fog = new THREE.FogExp2(0x7aa3c8, 0.008);
        
        // Wind system for vegetation movement
        this.windTime = 0;
        this.windStrength = 0.3;
        this.swayingObjects = [];
        
        // Camera
        this.camera = new THREE.PerspectiveCamera(
            75, 
            this.forestCanvas.width / this.forestCanvas.height, 
            0.1, 
            1000
        );
        this.camera.position.set(0, 2, 15);
        
        // Renderer
        this.renderer = new THREE.WebGLRenderer({ 
            canvas: this.forestCanvas,
            antialias: true 
        });
        this.renderer.setSize(this.forestCanvas.width, this.forestCanvas.height);
        this.renderer.shadowMap.enabled = true;
        this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
        this.renderer.outputEncoding = THREE.sRGBEncoding;
        this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
        this.renderer.toneMappingExposure = 1.1;
        this.renderer.physicallyCorrectLights = true;
        
        // Performance monitoring
        this.frameCount = 0;
        this.lastFPSCheck = Date.now();
        this.currentFPS = 60;
        
        // Enhanced Lighting for realism
        const ambientLight = new THREE.AmbientLight(0x4a5f7a, 0.35);
        this.scene.add(ambientLight);
        
        // Hemisphere light for sky/ground color variation
        const hemiLight = new THREE.HemisphereLight(0x88caff, 0x2d5016, 0.6);
        this.scene.add(hemiLight);
        
        // Main sun light (warm, golden)
        const mainLight = new THREE.DirectionalLight(0xffd89b, 0.8);
        mainLight.position.set(25, 35, 15);
        mainLight.castShadow = true;
        mainLight.shadow.mapSize.width = 4096;
        mainLight.shadow.mapSize.height = 4096;
        mainLight.shadow.camera.left = -80;
        mainLight.shadow.camera.right = 80;
        mainLight.shadow.camera.top = 80;
        mainLight.shadow.camera.bottom = -80;
        mainLight.shadow.camera.near = 0.5;
        mainLight.shadow.camera.far = 100;
        mainLight.shadow.bias = -0.0001;
        this.scene.add(mainLight);
        this.mainLight = mainLight;
        
        // Fill light (cool, blue from sky)
        const fillLight = new THREE.DirectionalLight(0x6b8cff, 0.4);
        fillLight.position.set(-20, 15, -15);
        fillLight.castShadow = true;
        fillLight.shadow.mapSize.width = 2048;
        fillLight.shadow.mapSize.height = 2048;
        this.scene.add(fillLight);
        
        // Rim light for depth
        const rimLight = new THREE.DirectionalLight(0xffffff, 0.3);
        rimLight.position.set(0, 5, -30);
        this.scene.add(rimLight);
        
        // Add point lights for magical atmosphere
        this.createAtmosphericLights();
        
        // Create forest environment
        this.createForestEnvironment();
        
        // Camera controls
        this.setupCameraControls();
        
        // Add ambient forest sounds
        this.setupAmbientAudio();
    }
    
    setupAmbientAudio() {
        // Create audio context for ambient sounds
        try {
            this.audioContext = new (window.AudioContext || window.webkitAudioContext)();
            this.audioEnabled = true;
            
            // Start ambient audio on first user interaction
            const startAudio = () => {
                if (this.audioContext.state === 'suspended') {
                    this.audioContext.resume();
                }
                this.playAmbientSounds();
                document.removeEventListener('click', startAudio);
                document.removeEventListener('keydown', startAudio);
            };
            
            document.addEventListener('click', startAudio, { once: true });
            document.addEventListener('keydown', startAudio, { once: true });
        } catch (e) {
            console.log('Audio not supported');
            this.audioEnabled = false;
        }
    }
    
    playAmbientSounds() {
        if (!this.audioEnabled || !this.audioContext) return;
        
        // Create subtle wind sound using oscillators
        const windOscillator = this.audioContext.createOscillator();
        const windGain = this.audioContext.createGain();
        const windFilter = this.audioContext.createBiquadFilter();
        
        windOscillator.type = 'sine';
        windOscillator.frequency.setValueAtTime(80, this.audioContext.currentTime);
        windFilter.type = 'lowpass';
        windFilter.frequency.setValueAtTime(200, this.audioContext.currentTime);
        windGain.gain.setValueAtTime(0.02, this.audioContext.currentTime);
        
        windOscillator.connect(windFilter);
        windFilter.connect(windGain);
        windGain.connect(this.audioContext.destination);
        
        windOscillator.start();
        
        // Modulate wind sound
        setInterval(() => {
            if (this.audioContext && windGain) {
                const variation = Math.random() * 0.015 + 0.01;
                windGain.gain.linearRampToValueAtTime(variation, this.audioContext.currentTime + 2);
            }
        }, 3000);
    }

    createForestEnvironment() {
        // Create expandable terrain system
        this.terrainTiles = [];
        this.createTerrainTile(0, 0);
        this.createTerrainTile(200, 0);
        this.createTerrainTile(-200, 0);
        this.createTerrainTile(0, 200);
        this.createTerrainTile(0, -200);
        this.createTerrainTile(200, 200);
        this.createTerrainTile(-200, -200);
        this.createTerrainTile(200, -200);
        this.createTerrainTile(-200, 200);
        
        // Add grass patches
        this.createGrassPatches();
        
        // Multi-layered trees for depth
        this.createTrees();
        
        // Flowers/bushes
        this.createFlowers();
        
        // Add rocks for realism
        this.createRocks();
    }

    createTerrainTile(offsetX, offsetZ) {
        const groundGeometry = new THREE.PlaneGeometry(200, 200, 150, 150);
        // Advanced procedural elevation with multiple noise layers
        const pos = groundGeometry.attributes.position;
        const colors = [];
        
        for (let i = 0; i < pos.count; i++) {
            const x = pos.getX(i) + offsetX;
            const y = pos.getY(i) + offsetZ;
            
            // Multi-octave noise for realistic terrain
            const e1 = Math.sin(x * 0.03) + Math.cos(y * 0.03);
            const e2 = Math.sin((x + y) * 0.01);
            const e3 = Math.sin(x * 0.08) * Math.cos(y * 0.08) * 0.3;
            const elevation = (e1 * 0.8 + e2 * 1.2 + e3) * 0.5;
            pos.setZ(i, elevation);
            
            // Vertex coloring for terrain variation (dirt, grass, moss)
            const height = elevation;
            let color;
            if (height > 0.4) {
                color = new THREE.Color(0x4a6b3a); // Higher grass
            } else if (height > 0) {
                color = new THREE.Color(0x355e2b); // Normal grass
            } else {
                color = new THREE.Color(0x2d4a24); // Lower moss
            }
            // Add random variation
            color.offsetHSL(0, 0, (Math.random() - 0.5) * 0.1);
            colors.push(color.r, color.g, color.b);
        }
        
        groundGeometry.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
        groundGeometry.computeVertexNormals();

        const groundMaterial = new THREE.MeshStandardMaterial({ 
            vertexColors: true,
            roughness: 0.95,
            metalness: 0.0,
            flatShading: false
        });
        const ground = new THREE.Mesh(groundGeometry, groundMaterial);
        ground.rotation.x = -Math.PI / 2;
        ground.position.x = offsetX;
        ground.position.z = offsetZ;
        ground.receiveShadow = true;
        this.scene.add(ground);
        
        this.terrainTiles.push({
            mesh: ground,
            x: offsetX,
            z: offsetZ
        });
    }

    createTrees() {
        // Create diverse forest with multiple tree species
        const treeTypes = ['pine', 'oak', 'birch'];
        
        for (let i = 0; i < 50; i++) {
            const treeType = treeTypes[Math.floor(Math.random() * treeTypes.length)];
            const tree = new THREE.Group();
            
            // Vary tree sizes for depth perception
            const scale = 0.6 + Math.random() * 1.2;
            const distance = 20 + Math.random() * 80;
            
            if (treeType === 'pine') {
                this.createPineTree(tree, scale);
            } else if (treeType === 'oak') {
                this.createOakTree(tree, scale);
            } else {
                this.createBirchTree(tree, scale);
            }
            
            // Position in circular pattern with depth - keep center clear
            const angle = (i / 50) * Math.PI * 2 + (Math.random() - 0.5) * 0.5;
            tree.position.x = Math.cos(angle) * distance + (Math.random() - 0.5) * 20;
            tree.position.z = Math.sin(angle) * distance + (Math.random() - 0.5) * 20;
            
            // Slight rotation for variety
            tree.rotation.y = Math.random() * Math.PI * 2;
            
            // Add to swaying objects for wind effect
            tree.userData.swaySpeed = 0.5 + Math.random() * 0.5;
            tree.userData.swayAmount = 0.02 + Math.random() * 0.03;
            tree.userData.originalRotation = tree.rotation.clone();
            this.swayingObjects.push(tree);
            
            this.scene.add(tree);
        }
    }
    
    createPineTree(tree, scale) {
        // Tall conifer with layered branches
        const trunkHeight = 6 + Math.random() * 4;
        const trunkGeometry = new THREE.CylinderGeometry(0.25 * scale, 0.4 * scale, trunkHeight, 8);
        const trunkMaterial = new THREE.MeshStandardMaterial({ 
            color: new THREE.Color().setHSL(0.08, 0.5, 0.18),
            roughness: 0.95,
            metalness: 0.0
        });
        const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
        trunk.position.y = trunkHeight / 2;
        trunk.castShadow = true;
        tree.add(trunk);
        
        // Layered pine needles
        const leafLayers = 5 + Math.floor(Math.random() * 3);
        for (let j = 0; j < leafLayers; j++) {
            const leafSize = (2.8 - j * 0.35) * scale;
            const leavesGeometry = new THREE.ConeGeometry(leafSize, leafSize * 1.2, 8);
            const leavesMaterial = new THREE.MeshStandardMaterial({ 
                color: new THREE.Color().setHSL(0.18, 0.7, 0.25 + Math.random() * 0.1),
                roughness: 0.8,
                metalness: 0.0
            });
            const leaves = new THREE.Mesh(leavesGeometry, leavesMaterial);
            leaves.position.y = trunkHeight * 0.4 + j * leafSize * 0.6;
            leaves.castShadow = true;
            leaves.receiveShadow = true;
            tree.add(leaves);
        }
    }
    
    createOakTree(tree, scale) {
        // Broad oak with thick trunk and round canopy
        const trunkHeight = 4 + Math.random() * 2;
        const trunkGeometry = new THREE.CylinderGeometry(0.4 * scale, 0.6 * scale, trunkHeight, 8);
        const trunkMaterial = new THREE.MeshStandardMaterial({ 
            color: new THREE.Color().setHSL(0.08, 0.4, 0.22),
            roughness: 0.9,
            metalness: 0.0
        });
        const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
        trunk.position.y = trunkHeight / 2;
        trunk.castShadow = true;
        tree.add(trunk);
        
        // Spherical canopy with multiple clusters
        for (let j = 0; j < 4; j++) {
            const leafSize = (2.2 + Math.random() * 0.8) * scale;
            const leavesGeometry = new THREE.SphereGeometry(leafSize, 8, 6);
            const leavesMaterial = new THREE.MeshStandardMaterial({ 
                color: new THREE.Color().setHSL(0.22, 0.65, 0.32 + Math.random() * 0.1),
                roughness: 0.75,
                metalness: 0.0
            });
            const leaves = new THREE.Mesh(leavesGeometry, leavesMaterial);
            const angle = (j / 4) * Math.PI * 2;
            leaves.position.x = Math.cos(angle) * leafSize * 0.4;
            leaves.position.y = trunkHeight + leafSize * 0.5;
            leaves.position.z = Math.sin(angle) * leafSize * 0.4;
            leaves.castShadow = true;
            leaves.receiveShadow = true;
            tree.add(leaves);
        }
    }
    
    createBirchTree(tree, scale) {
        // Slender birch with white bark
        const trunkHeight = 5 + Math.random() * 3;
        const trunkGeometry = new THREE.CylinderGeometry(0.2 * scale, 0.25 * scale, trunkHeight, 8);
        const trunkMaterial = new THREE.MeshStandardMaterial({ 
            color: 0xf0f0e8,
            roughness: 0.7,
            metalness: 0.0
        });
        const trunk = new THREE.Mesh(trunkGeometry, trunkMaterial);
        trunk.position.y = trunkHeight / 2;
        trunk.castShadow = true;
        tree.add(trunk);
        
        // Add dark birch bark stripes
        for (let s = 0; s < 3; s++) {
            const stripeGeometry = new THREE.CylinderGeometry(0.21 * scale, 0.26 * scale, 0.3, 8);
            const stripeMaterial = new THREE.MeshStandardMaterial({ 
                color: 0x2a2a2a,
                roughness: 0.8
            });
            const stripe = new THREE.Mesh(stripeGeometry, stripeMaterial);
            stripe.position.y = trunkHeight * (0.3 + s * 0.25);
            tree.add(stripe);
        }
        
        // Light, airy canopy
        const leafLayers = 2 + Math.floor(Math.random() * 2);
        for (let j = 0; j < leafLayers; j++) {
            const leafSize = (2.0 - j * 0.3) * scale;
            const leavesGeometry = new THREE.ConeGeometry(leafSize, leafSize * 1.3, 6);
            const leavesMaterial = new THREE.MeshStandardMaterial({ 
                color: new THREE.Color().setHSL(0.25, 0.6, 0.38 + Math.random() * 0.1),
                roughness: 0.7,
                metalness: 0.0,
                transparent: true,
                opacity: 0.9
            });
            const leaves = new THREE.Mesh(leavesGeometry, leavesMaterial);
            leaves.position.y = trunkHeight + j * leafSize * 0.7;
            leaves.castShadow = true;
            leaves.receiveShadow = true;
            tree.add(leaves);
        }
    }

    createFlowers() {
        // Wildflowers
        for (let i = 0; i < 60; i++) {
            const flowerGroup = new THREE.Group();
            const colors = [0xff69b4, 0xffd700, 0xff4500, 0x9370db, 0x00ced1, 0xff1493, 0xffa500];
            const c = colors[Math.floor(Math.random() * colors.length)];
            
            // Flower petals
            for (let p = 0; p < 5; p++) {
                const petalGeometry = new THREE.SphereGeometry(0.15, 8, 8);
                const petalMaterial = new THREE.MeshStandardMaterial({ 
                    color: c,
                    emissive: c,
                    emissiveIntensity: 0.2,
                    roughness: 0.5,
                    metalness: 0.0
                });
                const petal = new THREE.Mesh(petalGeometry, petalMaterial);
                const angle = (p / 5) * Math.PI * 2;
                petal.position.x = Math.cos(angle) * 0.15;
                petal.position.z = Math.sin(angle) * 0.15;
                petal.scale.set(1, 0.5, 1);
                flowerGroup.add(petal);
            }
            
            // Center
            const centerGeometry = new THREE.SphereGeometry(0.1);
            const centerMaterial = new THREE.MeshStandardMaterial({ 
                color: 0xffdd00,
                emissive: 0xffdd00,
                emissiveIntensity: 0.3
            });
            const center = new THREE.Mesh(centerGeometry, centerMaterial);
            flowerGroup.add(center);
            
            // Stem
            const stemGeometry = new THREE.CylinderGeometry(0.02, 0.02, 0.4);
            const stemMaterial = new THREE.MeshStandardMaterial({ color: 0x2d5016 });
            const stem = new THREE.Mesh(stemGeometry, stemMaterial);
            stem.position.y = -0.2;
            flowerGroup.add(stem);
            
            flowerGroup.position.x = (Math.random() - 0.5) * 90;
            flowerGroup.position.y = 0.3;
            flowerGroup.position.z = (Math.random() - 0.5) * 90;
            
            this.scene.add(flowerGroup);
        }
        
        // Mushrooms
        for (let i = 0; i < 30; i++) {
            const mushroomGroup = new THREE.Group();
            
            // Cap
            const capGeometry = new THREE.SphereGeometry(0.3, 8, 8, 0, Math.PI * 2, 0, Math.PI / 2);
            const capColors = [0xff4444, 0xff8844, 0xaa4444];
            const capColor = capColors[Math.floor(Math.random() * capColors.length)];
            const capMaterial = new THREE.MeshStandardMaterial({ 
                color: capColor,
                roughness: 0.7
            });
            const cap = new THREE.Mesh(capGeometry, capMaterial);
            cap.position.y = 0.3;
            mushroomGroup.add(cap);
            
            // White spots on cap
            for (let s = 0; s < 3; s++) {
                const spotGeometry = new THREE.SphereGeometry(0.05);
                const spotMaterial = new THREE.MeshStandardMaterial({ color: 0xffffff });
                const spot = new THREE.Mesh(spotGeometry, spotMaterial);
                spot.position.set(
                    (Math.random() - 0.5) * 0.3,
                    0.35,
                    (Math.random() - 0.5) * 0.3
                );
                mushroomGroup.add(spot);
            }
            
            // Stem
            const stemGeometry = new THREE.CylinderGeometry(0.1, 0.12, 0.4);
            const stemMaterial = new THREE.MeshStandardMaterial({ color: 0xf5f5dc });
            const stem = new THREE.Mesh(stemGeometry, stemMaterial);
            stem.position.y = 0.1;
            mushroomGroup.add(stem);
            
            mushroomGroup.position.x = (Math.random() - 0.5) * 85;
            mushroomGroup.position.y = 0;
            mushroomGroup.position.z = (Math.random() - 0.5) * 85;
            mushroomGroup.scale.set(0.8 + Math.random() * 0.6, 0.8 + Math.random() * 0.6, 0.8 + Math.random() * 0.6);
            
            this.scene.add(mushroomGroup);
        }
        
        // Ferns
        for (let i = 0; i < 40; i++) {
            const fernGroup = new THREE.Group();
            
            for (let f = 0; f < 5; f++) {
                const frondGeometry = new THREE.ConeGeometry(0.15, 0.8, 4);
                const frondMaterial = new THREE.MeshStandardMaterial({ 
                    color: 0x2d5520,
                    roughness: 0.8
                });
                const frond = new THREE.Mesh(frondGeometry, frondMaterial);
                const angle = (f / 5) * Math.PI * 2;
                frond.position.x = Math.cos(angle) * 0.1;
                frond.position.z = Math.sin(angle) * 0.1;
                frond.position.y = 0.3;
                frond.rotation.z = Math.PI / 6;
                frond.rotation.y = angle;
                fernGroup.add(frond);
            }
            
            fernGroup.position.x = (Math.random() - 0.5) * 90;
            fernGroup.position.y = 0;
            fernGroup.position.z = (Math.random() - 0.5) * 90;
            
            this.scene.add(fernGroup);
        }
    }

    createAtmosphericLights() {
        // Fireflies with glowing particles
        this.fireflies = [];
        for (let i = 0; i < 25; i++) {
            const fireflyGroup = new THREE.Group();
            
            // Glowing sphere
            const glowGeometry = new THREE.SphereGeometry(0.08, 8, 8);
            const glowColor = new THREE.Color().setHSL(0.15 + Math.random() * 0.1, 1, 0.6);
            const glowMaterial = new THREE.MeshBasicMaterial({ 
                color: glowColor,
                transparent: true,
                opacity: 0.8
            });
            const glow = new THREE.Mesh(glowGeometry, glowMaterial);
            fireflyGroup.add(glow);
            
            // Point light
            const light = new THREE.PointLight(glowColor, 0.6, 8);
            fireflyGroup.add(light);
            
            fireflyGroup.position.set(
                (Math.random() - 0.5) * 70,
                1 + Math.random() * 5,
                (Math.random() - 0.5) * 70
            );
            
            this.scene.add(fireflyGroup);
            this.fireflies.push({
                group: fireflyGroup,
                velocity: new THREE.Vector3(
                    (Math.random() - 0.5) * 0.02,
                    (Math.random() - 0.5) * 0.01,
                    (Math.random() - 0.5) * 0.02
                ),
                originalY: fireflyGroup.position.y,
                flickerSpeed: 0.05 + Math.random() * 0.1,
                flickerPhase: Math.random() * Math.PI * 2
            });
        }
        
        // Falling leaves particle system
        this.createFallingLeaves();
        
        // Dust particles for atmosphere
        this.createDustParticles();
        
        // Butterflies for life
        this.createButterflies();
    }
    
    createButterflies() {
        this.butterflies = [];
        
        for (let i = 0; i < 15; i++) {
            const butterflyGroup = new THREE.Group();
            
            // Wings
            const wingColors = [0xff69b4, 0xffd700, 0x00ced1, 0xff4500, 0x9370db];
            const wingColor = wingColors[Math.floor(Math.random() * wingColors.length)];
            
            // Left wing
            const leftWingGeometry = new THREE.CircleGeometry(0.15, 8);
            const wingMaterial = new THREE.MeshStandardMaterial({ 
                color: wingColor,
                side: THREE.DoubleSide,
                transparent: true,
                opacity: 0.8
            });
            const leftWing = new THREE.Mesh(leftWingGeometry, wingMaterial);
            leftWing.position.x = -0.1;
            leftWing.rotation.y = Math.PI / 6;
            butterflyGroup.add(leftWing);
            
            // Right wing
            const rightWing = new THREE.Mesh(leftWingGeometry, wingMaterial.clone());
            rightWing.position.x = 0.1;
            rightWing.rotation.y = -Math.PI / 6;
            butterflyGroup.add(rightWing);
            
            // Body
            const bodyGeometry = new THREE.CylinderGeometry(0.02, 0.02, 0.2, 6);
            const bodyMaterial = new THREE.MeshStandardMaterial({ color: 0x000000 });
            const body = new THREE.Mesh(bodyGeometry, bodyMaterial);
            body.rotation.z = Math.PI / 2;
            butterflyGroup.add(body);
            
            butterflyGroup.position.set(
                (Math.random() - 0.5) * 60,
                0.5 + Math.random() * 4,
                (Math.random() - 0.5) * 60
            );
            
            this.scene.add(butterflyGroup);
            this.butterflies.push({
                group: butterflyGroup,
                leftWing: leftWing,
                rightWing: rightWing,
                velocity: new THREE.Vector3(
                    (Math.random() - 0.5) * 0.03,
                    (Math.random() - 0.5) * 0.01,
                    (Math.random() - 0.5) * 0.03
                ),
                flapSpeed: 0.15 + Math.random() * 0.1,
                flapPhase: Math.random() * Math.PI * 2,
                pathPhase: Math.random() * Math.PI * 2
            });
        }
    }
    
    createDustParticles() {
        this.dustParticles = [];
        
        for (let i = 0; i < 60; i++) {
            const dustGeometry = new THREE.SphereGeometry(0.03, 4, 4);
            const dustMaterial = new THREE.MeshBasicMaterial({ 
                color: 0xffffff,
                transparent: true,
                opacity: 0.15
            });
            const dust = new THREE.Mesh(dustGeometry, dustMaterial);
            
            dust.position.set(
                (Math.random() - 0.5) * 100,
                Math.random() * 10,
                (Math.random() - 0.5) * 100
            );
            
            this.scene.add(dust);
            this.dustParticles.push({
                mesh: dust,
                velocity: new THREE.Vector3(
                    (Math.random() - 0.5) * 0.01,
                    (Math.random() - 0.5) * 0.005,
                    (Math.random() - 0.5) * 0.01
                ),
                floatSpeed: 0.01 + Math.random() * 0.02,
                floatPhase: Math.random() * Math.PI * 2
            });
        }
    }
    
    createFallingLeaves() {
        this.fallingLeaves = [];
        
        for (let i = 0; i < 40; i++) {
            const leafGeometry = new THREE.PlaneGeometry(0.2, 0.3);
            const leafColors = [0xd4a574, 0xc89858, 0xa67c52, 0xff8c42];
            const leafColor = leafColors[Math.floor(Math.random() * leafColors.length)];
            const leafMaterial = new THREE.MeshStandardMaterial({ 
                color: leafColor,
                side: THREE.DoubleSide,
                roughness: 0.8,
                transparent: true,
                opacity: 0.9
            });
            const leaf = new THREE.Mesh(leafGeometry, leafMaterial);
            
            leaf.position.set(
                (Math.random() - 0.5) * 100,
                5 + Math.random() * 10,
                (Math.random() - 0.5) * 100
            );
            
            leaf.rotation.set(
                Math.random() * Math.PI,
                Math.random() * Math.PI,
                Math.random() * Math.PI
            );
            
            this.scene.add(leaf);
            this.fallingLeaves.push({
                mesh: leaf,
                fallSpeed: 0.01 + Math.random() * 0.02,
                swaySpeed: 0.02 + Math.random() * 0.03,
                swayAmount: 0.5 + Math.random() * 1.5,
                rotationSpeed: new THREE.Vector3(
                    (Math.random() - 0.5) * 0.02,
                    (Math.random() - 0.5) * 0.02,
                    (Math.random() - 0.5) * 0.02
                ),
                startX: leaf.position.x
            });
        }
    }

    createGrassPatches() {
        // Dense grass clusters
        for (let i = 0; i < 150; i++) {
            const grassCluster = new THREE.Group();
            
            // Multiple blades per cluster
            for (let b = 0; b < 5; b++) {
                const grassGeometry = new THREE.ConeGeometry(0.05, 0.4 + Math.random() * 0.3, 3);
                const grassMaterial = new THREE.MeshStandardMaterial({ 
                    color: new THREE.Color().setHSL(0.25, 0.6 + Math.random() * 0.2, 0.2 + Math.random() * 0.15),
                    roughness: 0.85,
                    metalness: 0.0
                });
                const grass = new THREE.Mesh(grassGeometry, grassMaterial);
                
                grass.position.x = (Math.random() - 0.5) * 0.3;
                grass.position.z = (Math.random() - 0.5) * 0.3;
                grass.position.y = grass.geometry.parameters.height / 2;
                grass.rotation.y = Math.random() * Math.PI * 2;
                grass.rotation.z = (Math.random() - 0.5) * 0.2;
                
                grassCluster.add(grass);
            }
            
            grassCluster.position.x = (Math.random() - 0.5) * 95;
            grassCluster.position.y = 0;
            grassCluster.position.z = (Math.random() - 0.5) * 95;
            
            this.scene.add(grassCluster);
        }
    }

    createRocks() {
        // Rocks
        for (let i = 0; i < 40; i++) {
            const rockGeometry = new THREE.DodecahedronGeometry(0.3 + Math.random() * 0.7);
            const rockMaterial = new THREE.MeshStandardMaterial({ 
                color: new THREE.Color().setHSL(0, 0, 0.25 + Math.random() * 0.15),
                roughness: 0.85,
                metalness: 0.0,
                flatShading: true
            });
            const rock = new THREE.Mesh(rockGeometry, rockMaterial);
            
            rock.position.x = (Math.random() - 0.5) * 90;
            rock.position.y = 0.2;
            rock.position.z = (Math.random() - 0.5) * 90;
            rock.rotation.set(
                Math.random() * Math.PI,
                Math.random() * Math.PI,
                Math.random() * Math.PI
            );
            rock.castShadow = true;
            rock.receiveShadow = true;
            
            this.scene.add(rock);
        }
        
        // Fallen logs
        for (let i = 0; i < 15; i++) {
            const logLength = 3 + Math.random() * 4;
            const logRadius = 0.3 + Math.random() * 0.2;
            const logGeometry = new THREE.CylinderGeometry(logRadius, logRadius * 0.9, logLength, 12);
            const logMaterial = new THREE.MeshStandardMaterial({ 
                color: new THREE.Color().setHSL(0.08, 0.3, 0.2),
                roughness: 0.9,
                metalness: 0.0
            });
            const log = new THREE.Mesh(logGeometry, logMaterial);
            
            log.position.x = (Math.random() - 0.5) * 85;
            log.position.y = logRadius * 0.5;
            log.position.z = (Math.random() - 0.5) * 85;
            log.rotation.z = Math.PI / 2;
            log.rotation.y = Math.random() * Math.PI * 2;
            log.castShadow = true;
            log.receiveShadow = true;
            
            this.scene.add(log);
            
            // Add moss on some logs
            if (Math.random() > 0.5) {
                const mossGeometry = new THREE.SphereGeometry(logRadius * 0.4, 8, 8);
                const mossMaterial = new THREE.MeshStandardMaterial({ 
                    color: 0x2d5520,
                    roughness: 0.95
                });
                for (let m = 0; m < 3; m++) {
                    const moss = new THREE.Mesh(mossGeometry, mossMaterial);
                    moss.position.copy(log.position);
                    moss.position.x += (Math.random() - 0.5) * logLength * 0.4;
                    moss.position.y += logRadius * 0.8;
                    moss.scale.set(1 + Math.random() * 0.5, 0.6, 1 + Math.random() * 0.5);
                    this.scene.add(moss);
                }
            }
        }
        
        // Tree stumps
        for (let i = 0; i < 10; i++) {
            const stumpHeight = 0.8 + Math.random() * 0.6;
            const stumpRadius = 0.4 + Math.random() * 0.3;
            const stumpGeometry = new THREE.CylinderGeometry(stumpRadius, stumpRadius * 1.1, stumpHeight, 12);
            const stumpMaterial = new THREE.MeshStandardMaterial({ 
                color: new THREE.Color().setHSL(0.08, 0.35, 0.18),
                roughness: 0.9,
                metalness: 0.0
            });
            const stump = new THREE.Mesh(stumpGeometry, stumpMaterial);
            
            stump.position.x = (Math.random() - 0.5) * 80;
            stump.position.y = stumpHeight / 2;
            stump.position.z = (Math.random() - 0.5) * 80;
            stump.castShadow = true;
            stump.receiveShadow = true;
            
            this.scene.add(stump);
            
            // Add tree rings on top
            const ringsGeometry = new THREE.CylinderGeometry(stumpRadius * 0.95, stumpRadius * 0.95, 0.05, 12);
            const ringsMaterial = new THREE.MeshStandardMaterial({ 
                color: new THREE.Color().setHSL(0.08, 0.3, 0.25),
                roughness: 0.85
            });
            const rings = new THREE.Mesh(ringsGeometry, ringsMaterial);
            rings.position.copy(stump.position);
            rings.position.y = stumpHeight;
            this.scene.add(rings);
        }
    }


    createCollectibles() {
        // Magical crystals to collect
        for (let i = 0; i < 20; i++) {
            const crystalGroup = new THREE.Group();
            
            const geometry = new THREE.OctahedronGeometry(0.5);
            const hue = Math.random();
            const crystalColor = new THREE.Color().setHSL(hue, 1, 0.6);
            const material = new THREE.MeshStandardMaterial({
                color: crystalColor,
                emissive: crystalColor,
                emissiveIntensity: 0.5,
                transparent: true,
                opacity: 0.9,
                roughness: 0.1,
                metalness: 0.2
            });
            const crystal = new THREE.Mesh(geometry, material);
            crystalGroup.add(crystal);
            
            // Add glow ring around crystal
            const ringGeometry = new THREE.RingGeometry(0.6, 0.8, 16);
            const ringMaterial = new THREE.MeshBasicMaterial({
                color: crystalColor,
                transparent: true,
                opacity: 0.3,
                side: THREE.DoubleSide
            });
            const ring = new THREE.Mesh(ringGeometry, ringMaterial);
            ring.rotation.x = Math.PI / 2;
            crystalGroup.add(ring);
            
            // Add point light for glow
            const pointLight = new THREE.PointLight(crystalColor, 0.8, 5);
            crystalGroup.add(pointLight);
            
            crystalGroup.position.x = (Math.random() - 0.5) * 80;
            crystalGroup.position.y = 1 + Math.random() * 3;
            crystalGroup.position.z = (Math.random() - 0.5) * 80;
            
            crystalGroup.userData.rotationSpeed = 0.01 + Math.random() * 0.02;
            crystalGroup.userData.floatOffset = Math.random() * Math.PI * 2;
            crystalGroup.userData.originalY = crystalGroup.position.y;
            crystalGroup.userData.ring = ring;
            
            this.scene.add(crystalGroup);
            this.collectibles.push(crystalGroup);
        }
    }

    createCollectionEffect(position, color) {
        // Use shared geometry for better performance (prevents freeze)
        if (!this.particleGeometry) {
            this.particleGeometry = new THREE.SphereGeometry(0.1);
        }
        
        // Create burst of particles with reduced count for performance
        const particleCount = 15; // Reduced from 30 to prevent freeze
        const particles = [];
        
        for (let i = 0; i < particleCount; i++) {
            // Reuse geometry, only create new material
            const material = new THREE.MeshBasicMaterial({
                color: color,
                transparent: true,
                opacity: 1
            });
            const particle = new THREE.Mesh(this.particleGeometry, material);
            
            particle.position.copy(position);
            particle.velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 0.3,
                Math.random() * 0.3,
                (Math.random() - 0.5) * 0.3
            );
            
            this.scene.add(particle);
            particles.push(particle);
        }
        
        // Animate and remove particles (non-blocking)
        let lifetime = 0;
        const animateEffect = () => {
            lifetime++;
            particles.forEach(particle => {
                particle.position.add(particle.velocity);
                particle.velocity.y -= 0.01; // Gravity
                particle.material.opacity = 1 - (lifetime / 60);
            });
            
            if (lifetime < 60) {
                requestAnimationFrame(animateEffect);
            } else {
                // Clean up particles and materials
                particles.forEach(particle => {
                    this.scene.remove(particle);
                    particle.material.dispose(); // Prevent memory leak
                });
            }
        };
        
        // Start animation on next frame to prevent blocking
        requestAnimationFrame(animateEffect);
    }

    showVictoryMessage() {
        // Create non-blocking victory overlay
        const overlay = document.createElement('div');
        overlay.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: rgba(0, 0, 0, 0.9);
            color: #FFD700;
            padding: 40px 60px;
            border-radius: 20px;
            font-size: 32px;
            font-weight: bold;
            text-align: center;
            z-index: 10000;
            box-shadow: 0 0 50px rgba(255, 215, 0, 0.5);
            border: 3px solid #FFD700;
            animation: victoryPulse 1s ease-in-out infinite;
        `;
        overlay.innerHTML = `
            🎉 AMAZING! 🎉<br>
            <div style="font-size: 24px; margin-top: 15px;">
                You collected all crystals!<br>
                Your drawing has mastered the forest!
            </div>
            <div style="font-size: 16px; margin-top: 20px; color: #FFF;">
                Click anywhere to continue exploring
            </div>
        `;
        
        // Add animation keyframes if not already present
        if (!document.getElementById('victory-animation-style')) {
            const style = document.createElement('style');
            style.id = 'victory-animation-style';
            style.textContent = `
                @keyframes victoryPulse {
                    0%, 100% { transform: translate(-50%, -50%) scale(1); }
                    50% { transform: translate(-50%, -50%) scale(1.05); }
                }
            `;
            document.head.appendChild(style);
        }
        
        document.body.appendChild(overlay);
        
        // Remove on click (non-blocking)
        const removeOverlay = () => {
            overlay.style.transition = 'opacity 0.5s';
            overlay.style.opacity = '0';
            setTimeout(() => {
                if (overlay.parentNode) {
                    overlay.parentNode.removeChild(overlay);
                }
            }, 500);
            document.removeEventListener('click', removeOverlay);
        };
        
        setTimeout(() => {
            document.addEventListener('click', removeOverlay);
        }, 500); // Prevent immediate dismissal
    }

    setupCameraControls() {
        this.mouseX = 0;
        this.mouseY = 0;
        this.isPointerLocked = false;
        
        // Left click selects drawings in explore mode (embody), not pointer lock
        this.forestCanvas.addEventListener('click', (e) => this.handleExploreClick(e));
        
        document.addEventListener('pointerlockchange', () => {
            this.isPointerLocked = document.pointerLockElement === this.forestCanvas;
        });
        
        document.addEventListener('mousemove', (event) => {
            if (this.isPointerLocked && this.exploreMode) {
                this.mouseX += event.movementX * 0.0005; // Much slower mouse sensitivity
                this.mouseY -= event.movementY * 0.0005; // Much slower mouse sensitivity
                this.mouseY = Math.max(-Math.PI / 2, Math.min(Math.PI / 2, this.mouseY));
            }
        });
        
        // Press 'L' to toggle Look mode (pointer lock) while in explore mode
        document.addEventListener('keydown', (e) => {
            if (e.key.toLowerCase() === 'l' && this.exploreMode) {
                if (this.isPointerLocked) {
                    document.exitPointerLock();
                } else {
                    this.forestCanvas.requestPointerLock();
                }
            }
        });
    }

    // Click-to-embody during explore mode
    handleExploreClick(e) {
        if (!this.exploreMode) return;
        // If in look mode, ignore clicks (used for camera)
        if (this.isPointerLocked) return;
        
        const rect = this.forestCanvas.getBoundingClientRect();
        this.mouseNDC.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
        this.mouseNDC.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
        
        this.raycaster.setFromCamera(this.mouseNDC, this.camera);
        const candidates = [...this.animatedObjects, ...this.drawings];
        if (candidates.length === 0) return;
        const intersects = this.raycaster.intersectObjects(candidates, true);
        if (!intersects || intersects.length === 0) return;
        
        let obj = intersects[0].object;
        // Climb up to the drawing group
        while (obj && obj.parent && !(obj.userData && obj.userData.isDrawing)) {
            obj = obj.parent;
        }
        if (!obj || !obj.userData || !obj.userData.isDrawing) return;
        if (this.avatar === obj) return; // Already controlling
        
        this.switchAvatarTo(obj);
    }

    switchAvatarTo(newAvatar) {
        // Return current avatar to its original state
        if (this.avatar) {
            // Restore to animated or static based on original state
            if (this.avatar.userData.wasAnimated) {
                this.avatar.userData.isAnimated = true;
                this.animatedObjects.push(this.avatar);
            } else {
                this.avatar.userData.isAnimated = false;
                this.drawings.push(this.avatar);
            }
        }
        
        // Remove new avatar from any lists and remember its state
        const ai = this.animatedObjects.indexOf(newAvatar);
        if (ai > -1) {
            this.animatedObjects.splice(ai, 1);
            newAvatar.userData.wasAnimated = true; // Remember it was animated
        } else {
            newAvatar.userData.wasAnimated = false; // It was static
        }
        const di = this.drawings.indexOf(newAvatar);
        if (di > -1) this.drawings.splice(di, 1);
        newAvatar.userData.isAnimated = false; // Stop animation while controlling
        
        // Set as avatar
        this.avatar = newAvatar;
        
        // Position camera behind the new avatar smoothly
        this.camera.position.set(
            this.avatar.position.x,
            this.avatar.position.y + 3,
            this.avatar.position.z + 8
        );
        this.camera.lookAt(this.avatar.position);
    }

    setupEventListeners() {
        // Color picker
        document.getElementById('color-picker').addEventListener('change', (e) => {
            this.currentColor = e.target.value;
        });
        
        // Brush size
        document.getElementById('brush-size').addEventListener('input', (e) => {
            this.currentBrushSize = e.target.value;
        });
        
        // Clear canvas
        document.getElementById('clear-canvas').addEventListener('click', () => {
            this.clearDrawingCanvas();
        });
        
        // Undo button
        document.getElementById('undo-btn').addEventListener('click', () => {
            this.undo();
        });
        
        // Redo button
        document.getElementById('redo-btn').addEventListener('click', () => {
            this.redo();
        });
        
        // Eraser button
        document.getElementById('eraser-btn').addEventListener('click', (e) => {
            const btn = e.target;
            if (btn.classList.contains('active')) {
                btn.classList.remove('active');
                this.drawMode();
                btn.textContent = '🧹 Eraser';
            } else {
                btn.classList.add('active');
                this.eraseMode();
                btn.textContent = '✏️ Draw';
            }
        });
        
        // Keyboard shortcuts for undo/redo
        window.addEventListener('keydown', (e) => {
            if ((e.ctrlKey || e.metaKey) && e.key === 'z' && !e.shiftKey) {
                e.preventDefault();
                this.undo();
            }
            if ((e.ctrlKey || e.metaKey) && (e.key === 'y' || (e.key === 'z' && e.shiftKey))) {
                e.preventDefault();
                this.redo();
            }
        });
        
        // Image upload
        document.getElementById('image-upload').addEventListener('change', (e) => {
            this.handleImageUpload(e);
        });
        
        // Add drawing to forest (static display)
        document.getElementById('add-to-forest').addEventListener('click', () => {
            this.addDrawingToForest();
        });
        
        // Animate drawing (make it move autonomously)
        document.getElementById('animate-drawing').addEventListener('click', () => {
            this.animateDrawing();
        });
        
        // Explore with drawing (first-person control)
        document.getElementById('explore-mode').addEventListener('click', () => {
            this.startExploreMode();
        });
        
        // Clear forest
        document.getElementById('clear-forest').addEventListener('click', () => {
            this.clearAnimatedObjects();
        });
        
        // Toggle animation
        document.getElementById('toggle-animation').addEventListener('click', (e) => {
            this.animationPaused = !this.animationPaused;
            e.target.textContent = this.animationPaused ? 'Resume Animation' : 'Pause Animation';
        });

        // Save game button
        document.getElementById('save-game-btn').addEventListener('click', () => {
            this.saveGame();
        });

        // Main menu button
        document.getElementById('main-menu-btn').addEventListener('click', () => {
            if (confirm('Return to main menu? Make sure to save your game first!')) {
                window.location.href = 'intro.html';
            }
        });

        window.addEventListener('keydown', (e) => {
            this.keys[e.key.toLowerCase()] = true;
        });

        window.addEventListener('keyup', (e) => {
            this.keys[e.key.toLowerCase()] = false;
        });

        // Mouse events for drag and drop
        this.forestCanvas.addEventListener('mousedown', (e) => {
            if (this.exploreMode) return;
            this.handleDrawingMouseDown(e);
        });

        this.forestCanvas.addEventListener('mousemove', (e) => {
            if (this.exploreMode) return;
            this.handleDrawingMouseMove(e);
        });

        this.forestCanvas.addEventListener('mouseup', (e) => {
            if (this.exploreMode) return;
            this.handleDrawingMouseUp(e);
        });

        // Touch events for mobile
        this.forestCanvas.addEventListener('touchstart', (e) => {
            if (this.exploreMode) return;
            this.handleDrawingTouchStart(e);
        });

        this.forestCanvas.addEventListener('touchmove', (e) => {
            if (this.exploreMode) return;
            this.handleDrawingTouchMove(e);
        });

        this.forestCanvas.addEventListener('touchend', (e) => {
            if (this.exploreMode) return;
            this.handleDrawingTouchEnd(e);
        });

        // Delete button for mobile/touch
        document.getElementById('delete-selected').addEventListener('click', () => {
            this.deleteSelectedDrawing();
        });

        // Delete key to remove selected drawing (desktop)
        window.addEventListener('keydown', (e) => {
            if (e.key === 'Delete' && this.selectedDrawing) {
                this.deleteSelectedDrawing();
            }
            // ESC key to exit explore mode
            if (e.key === 'Escape' && this.exploreMode) {
                this.exitExploreMode();
            }
        });

        // Exit explore mode button
        document.getElementById('exit-explore').addEventListener('click', () => {
            this.exitExploreMode();
        });

        // Fullscreen button
        document.getElementById('fullscreen-btn').addEventListener('click', () => {
            this.toggleFullscreen();
        });

        // F key for fullscreen toggle
        window.addEventListener('keydown', (e) => {
            if (e.key === 'f' && this.exploreMode && !e.ctrlKey && !e.metaKey) {
                e.preventDefault();
                this.toggleFullscreen();
            }
        });

        // Listen for fullscreen changes to resize canvas
        document.addEventListener('fullscreenchange', () => {
            this.handleFullscreenChange();
        });
        document.addEventListener('webkitfullscreenchange', () => {
            this.handleFullscreenChange();
        });
        document.addEventListener('mozfullscreenchange', () => {
            this.handleFullscreenChange();
        });
        document.addEventListener('MSFullscreenChange', () => {
            this.handleFullscreenChange();
        });
    }

    handleFullscreenChange() {
        // Resize canvas when entering/exiting fullscreen
        const forestContainer = document.querySelector('.forest-container');
        const forestCanvas = document.getElementById('forest-canvas');
        
        if (!document.fullscreenElement && 
            !document.webkitFullscreenElement && 
            !document.mozFullScreenElement && 
            !document.msFullscreenElement) {
            // Exiting fullscreen - reset all inline styles
            if (forestContainer) {
                forestContainer.removeAttribute('style');
            }
            if (forestCanvas) {
                forestCanvas.removeAttribute('style');
            }
            
            // Force reflow
            if (forestContainer) {
                void forestContainer.offsetHeight;
            }
            
            // Resize after a short delay to let the DOM settle
            setTimeout(() => {
                this.resizeCanvases();
            }, 150);
        } else {
            // Entering fullscreen
            setTimeout(() => {
                this.resizeCanvases();
            }, 150);
        }
    }

    startDrawing(e) {
        // Save state before starting to draw (for first stroke after clear)
        if (this.undoStack.length === 1) {
            // Only one state (the blank canvas), save it again as "before" state
            this.saveDrawingState();
        }
        this.isDrawing = true;
        this.draw(e);
    }

    draw(e) {
        if (!this.isDrawing) return;
        
        const rect = this.drawingCanvas.getBoundingClientRect();
        const x = e.clientX - rect.left;
        const y = e.clientY - rect.top;
        
        // Don't override globalCompositeOperation - it's set by eraser/draw mode
        if (!this.isErasing) {
            this.drawingCtx.strokeStyle = this.currentColor;
        }
        this.drawingCtx.lineWidth = this.currentBrushSize;
        
        this.drawingCtx.lineTo(x, y);
        this.drawingCtx.stroke();
        this.drawingCtx.beginPath();
        this.drawingCtx.moveTo(x, y);
    }

    stopDrawing() {
        if (this.isDrawing) {
            this.isDrawing = false;
            this.drawingCtx.beginPath();
            // Save state AFTER stroke is complete
            this.saveDrawingState();
        }
    }

    saveDrawingState() {
        const imageData = this.drawingCtx.getImageData(0, 0, this.drawingCanvas.width, this.drawingCanvas.height);
        this.undoStack.push(imageData);
        // Limit undo stack to 20 states
        if (this.undoStack.length > 20) {
            this.undoStack.shift();
        }
        // Clear redo stack when new drawing is made
        this.redoStack = [];
    }

    undo() {
        if (this.undoStack.length <= 1) return; // Need at least 2 states (initial + one stroke)
        
        // Pop the current state and save to redo
        const currentState = this.undoStack.pop();
        this.redoStack.push(currentState);
        
        // Get the previous state (now at the top of the stack)
        const previousState = this.undoStack[this.undoStack.length - 1];
        
        // Restore previous state
        this.drawingCtx.putImageData(previousState, 0, 0);
    }

    redo() {
        if (this.redoStack.length === 0) return;
        
        // Save current state to undo stack
        const currentState = this.drawingCtx.getImageData(0, 0, this.drawingCanvas.width, this.drawingCanvas.height);
        this.undoStack.push(currentState);
        
        // Get next state
        const nextState = this.redoStack.pop();
        this.drawingCtx.putImageData(nextState, 0, 0);
    }

    eraseMode() {
        this.isErasing = true;
        this.drawingCtx.globalCompositeOperation = 'destination-out';
    }

    drawMode() {
        this.isErasing = false;
        this.drawingCtx.globalCompositeOperation = 'source-over';
    }

    clearDrawingCanvas() {
        this.drawingCtx.clearRect(0, 0, this.drawingCanvas.width, this.drawingCanvas.height);
        // Reset undo/redo stacks when clearing
        this.undoStack = [];
        this.redoStack = [];
        // Reset to draw mode (in case eraser was active)
        this.isErasing = false;
        this.drawingCtx.globalCompositeOperation = 'source-over';
        const eraserBtn = document.getElementById('eraser-btn');
        if (eraserBtn) {
            eraserBtn.classList.remove('active');
            eraserBtn.textContent = '🧹 Eraser';
        }
        // Save the cleared state as first undo state
        this.saveDrawingState();
    }

    setupChatbot() {
        const chatBubble = document.getElementById('chatbot-bubble');
        const chatHeader = chatBubble.querySelector('.chatbot-header');
        const toggleBtn = document.getElementById('toggle-chat');
        const sendBtn = document.getElementById('send-chat');
        const chatInput = document.getElementById('chat-input');
        
        // Start collapsed as a bubble
        chatBubble.classList.add('collapsed');
        
        // Optimized dragging with better performance
        let isDragging = false;
        let dragStartTime = 0;
        let offsetX = 0;
        let offsetY = 0;
        
        chatHeader.addEventListener('mousedown', (e) => {
            // If collapsed, expand on click instead of dragging
            if (chatBubble.classList.contains('collapsed')) {
                chatBubble.classList.remove('collapsed');
                return;
            }
            
            if (e.target === toggleBtn) return;
            
            isDragging = true;
            dragStartTime = Date.now();
            
            const rect = chatBubble.getBoundingClientRect();
            offsetX = e.clientX - rect.left;
            offsetY = e.clientY - rect.top;
            
            chatBubble.style.transition = 'none';
            chatBubble.style.animation = 'none';
            e.preventDefault();
        });
        
        document.addEventListener('mousemove', (e) => {
            if (!isDragging || chatBubble.classList.contains('collapsed')) return;
            
            const x = e.clientX - offsetX;
            const y = e.clientY - offsetY;
            
            chatBubble.style.left = x + 'px';
            chatBubble.style.top = y + 'px';
            chatBubble.style.right = 'auto';
            chatBubble.style.bottom = 'auto';
        });
        
        document.addEventListener('mouseup', (e) => {
            if (isDragging) {
                isDragging = false;
                chatBubble.style.transition = '';
                chatBubble.style.animation = '';
                
                // If it was a quick click (not a drag), don't do anything
                const dragDuration = Date.now() - dragStartTime;
                if (dragDuration < 150) {
                    // Quick click, not a drag
                }
            }
        });
        
        // Toggle collapse/expand
        toggleBtn.addEventListener('click', (e) => {
            e.stopPropagation();
            e.preventDefault();
            chatBubble.classList.add('collapsed');
        });
        
        // Send message
        const sendMessage = () => {
            const message = chatInput.value.trim();
            if (!message) return;
            
            this.addChatMessage(message, 'user');
            chatInput.value = '';
            
            // Process command
            setTimeout(() => {
                this.processCommand(message);
            }, 500);
        };
        
        sendBtn.addEventListener('click', sendMessage);
        chatInput.addEventListener('keypress', (e) => {
            if (e.key === 'Enter') sendMessage();
        });
    }

    addChatMessage(message, type) {
        const messagesDiv = document.getElementById('chat-messages');
        const messageDiv = document.createElement('div');
        messageDiv.className = type === 'user' ? 'user-message' : 'bot-message';
        messageDiv.innerHTML = message;
        messagesDiv.appendChild(messageDiv);
        messagesDiv.scrollTop = messagesDiv.scrollHeight;
    }

    processCommand(command) {
        const cmd = command.toLowerCase();
        
        if (!this.selectedDrawing) {
            this.addChatMessage('Please select a drawing first by clicking on it!', 'bot');
            return;
        }
        
        // Greetings
        if (cmd.includes('hi') || cmd.includes('hello') || cmd.includes('hey')) {
            const greetings = [
                '👋 Hello! I\'m ready to help!',
                '✨ Hi there! What would you like me to do?',
                '🎨 Hey! Your drawing is listening!'
            ];
            this.addChatMessage(greetings[Math.floor(Math.random() * greetings.length)], 'bot');
            return;
        }
        
        // Come closer
        if (cmd.includes('come') && (cmd.includes('closer') || cmd.includes('here'))) {
            this.addChatMessage('🏃 Coming closer to the camera!', 'bot');
            this.executeCommand(this.selectedDrawing, 'comeCloser');
            return;
        }
        
        // Fly
        if (cmd.includes('fly') || cmd.includes('soar')) {
            this.addChatMessage('🦅 Flying high!', 'bot');
            this.executeCommand(this.selectedDrawing, 'fly');
            return;
        }
        
        // Walk
        if (cmd.includes('walk') || cmd.includes('move')) {
            this.addChatMessage('🚶 Walking around!', 'bot');
            this.executeCommand(this.selectedDrawing, 'walk');
            return;
        }
        
        // Run
        if (cmd.includes('run') || cmd.includes('fast') || cmd.includes('sprint')) {
            this.addChatMessage('🏃 Running fast!', 'bot');
            this.executeCommand(this.selectedDrawing, 'run');
            return;
        }
        
        // Jump
        if (cmd.includes('jump') || cmd.includes('bounce') || cmd.includes('hop')) {
            this.addChatMessage('🦘 Jumping!', 'bot');
            this.executeCommand(this.selectedDrawing, 'jump');
            return;
        }
        
        // Stop
        if (cmd.includes('stop') || cmd.includes('stay') || cmd.includes('still') || cmd.includes('freeze')) {
            this.addChatMessage('🛑 Stopping!', 'bot');
            this.executeCommand(this.selectedDrawing, 'stop');
            return;
        }
        
        // Dance/Spin
        if (cmd.includes('dance') || cmd.includes('spin') || cmd.includes('twirl')) {
            this.addChatMessage('💃 Dancing!', 'bot');
            this.executeCommand(this.selectedDrawing, 'dance');
            return;
        }
        
        // Follow
        if (cmd.includes('follow')) {
            this.addChatMessage('👣 Following you!', 'bot');
            this.executeCommand(this.selectedDrawing, 'follow');
            return;
        }
        
        // Flip
        if (cmd.includes('flip') || cmd.includes('backflip')) {
            this.addChatMessage('🤸 Doing a backflip!', 'bot');
            this.executeCommand(this.selectedDrawing, 'flip');
            return;
        }
        
        // Roll
        if (cmd.includes('roll') || cmd.includes('barrel')) {
            this.addChatMessage('🌀 Barrel rolling!', 'bot');
            this.executeCommand(this.selectedDrawing, 'roll');
            return;
        }
        
        // Shake
        if (cmd.includes('shake') || cmd.includes('wiggle')) {
            this.addChatMessage('🥤 Shaking it!', 'bot');
            this.executeCommand(this.selectedDrawing, 'shake');
            return;
        }
        
        // Grow
        if (cmd.includes('grow') || cmd.includes('bigger') || cmd.includes('large')) {
            this.addChatMessage('📈 Growing bigger!', 'bot');
            this.executeCommand(this.selectedDrawing, 'grow');
            return;
        }
        
        // Shrink
        if (cmd.includes('shrink') || cmd.includes('smaller') || cmd.includes('tiny')) {
            this.addChatMessage('📉 Shrinking down!', 'bot');
            this.executeCommand(this.selectedDrawing, 'shrink');
            return;
        }
        
        // Glow
        if (cmd.includes('glow') || cmd.includes('shine') || cmd.includes('light') || cmd.includes('sun')) {
            this.addChatMessage('☀️ Glowing like the sun!', 'bot');
            this.executeCommand(this.selectedDrawing, 'glow');
            return;
        }
        
        // Teleport
        if (cmd.includes('teleport') || cmd.includes('warp') || cmd.includes('blink')) {
            this.addChatMessage('⚡ Teleporting!', 'bot');
            this.executeCommand(this.selectedDrawing, 'teleport');
            return;
        }
        
        // Reset
        if (cmd.includes('reset') || cmd.includes('back') || cmd.includes('normal')) {
            this.addChatMessage('🔄 Resetting to normal!', 'bot');
            this.executeCommand(this.selectedDrawing, 'reset');
            return;
        }
        
        // Unknown command
        this.addChatMessage('🤔 I didn\'t understand that. Try commands like: fly, dance, flip, grow, glow, teleport, or check the command list!', 'bot');
    }

    executeCommand(drawing, command) {
        // Store command in drawing's userData
        drawing.userData.aiCommand = command;
        drawing.userData.commandStartTime = Date.now();
        
        console.log(`✅ Executing command: ${command} on drawing at position:`, drawing.position);
        
        // Visual feedback - brief flash
        if (drawing.children[0] && drawing.children[0].material) {
            const originalEmissive = drawing.children[0].material.emissive ? 
                drawing.children[0].material.emissive.clone() : 
                new THREE.Color(0, 0, 0);
            
            drawing.children[0].material.emissive = new THREE.Color(1, 1, 0);
            setTimeout(() => {
                if (drawing.children[0] && drawing.children[0].material) {
                    drawing.children[0].material.emissive = originalEmissive;
                }
            }, 200);
        }
        
        // Make sure it's animated if not already
        if (!drawing.userData.isAnimated) {
            this.makeDrawingAnimated(drawing);
        }
    }

    executeAIBehavior(drawing, time) {
        const command = drawing.userData.aiCommand;
        
        switch(command) {
            case 'comeCloser':
                // Move towards camera
                const cameraPos = this.camera.position;
                const dx = cameraPos.x - drawing.position.x;
                const dz = cameraPos.z - drawing.position.z;
                const distance = Math.sqrt(dx * dx + dz * dz);
                
                if (distance > 5) {
                    drawing.position.x += (dx / distance) * 0.2;
                    drawing.position.z += (dz / distance) * 0.2;
                }
                drawing.rotation.y += 0.03;
                drawing.children[0].position.y = Math.sin(time * 4) * 0.15;
                break;
                
            case 'fly':
                // Fly high and smooth
                drawing.position.y += (8 - drawing.position.y) * 0.02;
                drawing.position.x += Math.sin(time) * 0.05;
                drawing.position.z += Math.cos(time) * 0.05;
                drawing.rotation.y += 0.04;
                drawing.children[0].position.y = Math.sin(time * 2) * 0.3;
                break;
                
            case 'walk':
                // Slow walking movement
                if (!drawing.userData.walkAngle) drawing.userData.walkAngle = 0;
                drawing.userData.walkAngle += 0.02;
                drawing.position.x += Math.cos(drawing.userData.walkAngle) * 0.05;
                drawing.position.z += Math.sin(drawing.userData.walkAngle) * 0.05;
                drawing.rotation.y = drawing.userData.walkAngle;
                drawing.children[0].position.y = Math.abs(Math.sin(time * 4)) * 0.1;
                break;
                
            case 'run':
                // Fast running movement
                if (!drawing.userData.runAngle) drawing.userData.runAngle = 0;
                drawing.userData.runAngle += 0.05;
                drawing.position.x += Math.cos(drawing.userData.runAngle) * 0.15;
                drawing.position.z += Math.sin(drawing.userData.runAngle) * 0.15;
                drawing.rotation.y = drawing.userData.runAngle;
                drawing.children[0].position.y = Math.abs(Math.sin(time * 8)) * 0.2;
                break;
                
            case 'jump':
                // Jumping motion
                const jumpHeight = Math.abs(Math.sin(time * 3)) * 4;
                drawing.position.y = 2 + jumpHeight;
                drawing.rotation.y += 0.05;
                drawing.children[0].rotation.x = Math.sin(time * 3) * 0.3;
                break;
                
            case 'stop':
                // Stay still
                drawing.rotation.y += 0.01;
                break;
                
            case 'dance':
                // Dancing motion
                drawing.rotation.y += 0.1;
                drawing.position.y = 2 + Math.sin(time * 5) * 0.5;
                drawing.children[0].rotation.z = Math.sin(time * 4) * 0.3;
                drawing.children[0].position.y = Math.sin(time * 6) * 0.3;
                break;
                
            case 'follow':
                // Follow camera
                const camPos = this.camera.position;
                const targetX = camPos.x - Math.sin(this.cameraAngle) * 5;
                const targetZ = camPos.z - Math.cos(this.cameraAngle) * 5;
                drawing.position.x += (targetX - drawing.position.x) * 0.05;
                drawing.position.z += (targetZ - drawing.position.z) * 0.05;
                drawing.rotation.y += 0.03;
                drawing.children[0].position.y = Math.sin(time * 4) * 0.15;
                break;
                
            case 'flip':
                // Backflip animation
                drawing.rotation.x = Math.sin(time * 3) * Math.PI * 2;
                drawing.position.y = 2 + Math.abs(Math.sin(time * 3)) * 3;
                drawing.rotation.y += 0.02;
                break;
                
            case 'roll':
                // Barrel roll
                drawing.rotation.z = Math.sin(time * 4) * Math.PI * 2;
                drawing.position.x += Math.sin(time * 2) * 0.1;
                drawing.position.z += Math.cos(time * 2) * 0.1;
                drawing.rotation.y += 0.05;
                break;
                
            case 'shake':
                // Shake/wiggle
                drawing.position.x += Math.sin(time * 20) * 0.2;
                drawing.position.z += Math.cos(time * 20) * 0.2;
                drawing.rotation.y += Math.sin(time * 15) * 0.1;
                drawing.children[0].rotation.z = Math.sin(time * 15) * 0.3;
                break;
                
            case 'grow':
                // Grow bigger
                const growScale = 1 + Math.sin(time * 2) * 0.5;
                drawing.scale.set(growScale, growScale, growScale);
                drawing.rotation.y += 0.02;
                drawing.position.y = 2 + (growScale - 1) * 0.5;
                break;
                
            case 'shrink':
                // Shrink smaller
                const shrinkScale = 0.5 + Math.sin(time * 2) * 0.3;
                drawing.scale.set(shrinkScale, shrinkScale, shrinkScale);
                drawing.rotation.y += 0.03;
                drawing.position.y = 2 - (1 - shrinkScale) * 0.5;
                break;
                
            case 'glow':
                // Glow effect like the sun - bright and radiant
                if (!drawing.userData.glowIntensity) drawing.userData.glowIntensity = 0;
                drawing.userData.glowIntensity = Math.sin(time * 2) * 0.3 + 0.7; // Brighter base
                drawing.rotation.y += 0.04;
                drawing.position.y = 2 + Math.sin(time * 2) * 0.3;
                
                // Pulsing scale for radiance effect
                const glowScale = 1 + Math.sin(time * 3) * 0.15;
                drawing.scale.set(glowScale, glowScale, glowScale);
                
                // Create or update point light for sun effect
                if (!drawing.userData.glowLight) {
                    drawing.userData.glowLight = new THREE.PointLight(0xffaa00, 3, 20);
                    drawing.add(drawing.userData.glowLight);
                }
                // Pulse the light intensity
                drawing.userData.glowLight.intensity = 2 + drawing.userData.glowIntensity * 2;
                drawing.userData.glowLight.color.setHex(0xffaa00);
                
                // Add intense sun-like glow to all layers
                drawing.children.forEach((child, index) => {
                    if (child.material && child.type === 'Mesh') {
                        // Ensure material has emissive property
                        if (!child.material.emissive) {
                            child.material.emissive = new THREE.Color(0, 0, 0);
                        }
                        // Bright yellow-orange sun color
                        const intensity = drawing.userData.glowIntensity * (1 - index * 0.1);
                        child.material.emissive.setRGB(
                            intensity * 1.5,      // Red channel - very bright
                            intensity * 1.2,      // Green channel - bright
                            intensity * 0.3       // Blue channel - less for warm glow
                        );
                        if (child.material.emissiveIntensity !== undefined) {
                            child.material.emissiveIntensity = 2.0; // Extra brightness
                        }
                        child.material.needsUpdate = true;
                    }
                });
                break;
                
            case 'teleport':
                // Teleport to random location
                if (!drawing.userData.teleportTime || time - drawing.userData.teleportTime > 2) {
                    drawing.userData.teleportTime = time;
                    drawing.position.x = (Math.random() - 0.5) * 40;
                    drawing.position.z = (Math.random() - 0.5) * 40;
                    drawing.position.y = 2 + Math.random() * 5;
                }
                // Spin while teleporting
                drawing.rotation.y += 0.2;
                drawing.children[0].rotation.x = Math.sin(time * 10) * 0.5;
                break;
                
            case 'reset':
                // Reset to original position and state
                if (drawing.userData.originalPosition) {
                    drawing.position.x += (drawing.userData.originalPosition.x - drawing.position.x) * 0.05;
                    drawing.position.y += (drawing.userData.originalPosition.y - drawing.position.y) * 0.05;
                    drawing.position.z += (drawing.userData.originalPosition.z - drawing.position.z) * 0.05;
                }
                drawing.scale.set(1, 1, 1);
                drawing.rotation.x = 0;
                drawing.rotation.z = 0;
                drawing.rotation.y += 0.01;
                
                // Reset glow effect and remove light
                drawing.children.forEach(child => {
                    if (child.material && child.material.emissive) {
                        child.material.emissive.set(0, 0, 0);
                        if (child.material.emissiveIntensity !== undefined) {
                            child.material.emissiveIntensity = 0;
                        }
                        child.material.needsUpdate = true;
                    }
                });
                
                // Remove glow light if it exists
                if (drawing.userData.glowLight) {
                    drawing.remove(drawing.userData.glowLight);
                    drawing.userData.glowLight = null;
                }
                
                // Check if close to original position, then stop command
                if (drawing.userData.originalPosition) {
                    const dist = Math.sqrt(
                        Math.pow(drawing.position.x - drawing.userData.originalPosition.x, 2) +
                        Math.pow(drawing.position.y - drawing.userData.originalPosition.y, 2) +
                        Math.pow(drawing.position.z - drawing.userData.originalPosition.z, 2)
                    );
                    if (dist < 0.1) {
                        drawing.userData.aiCommand = null;
                    }
                }
                break;
        }
    }

    handleImageUpload(event) {
        const file = event.target.files[0];
        if (!file) return;

        const reader = new FileReader();
        reader.onload = (e) => {
            const img = new Image();
            img.onload = () => {
                // Clear canvas
                this.clearDrawingCanvas();
                
                // Create temporary canvas for processing
                const tempCanvas = document.createElement('canvas');
                tempCanvas.width = img.width;
                tempCanvas.height = img.height;
                const tempCtx = tempCanvas.getContext('2d');
                
                // Draw image to temp canvas
                tempCtx.drawImage(img, 0, 0);
                
                // Get image data for background removal
                const imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
                const data = imageData.data;
                
                // Remove background (make white/light colors transparent)
                // Sample corner pixel as background color
                const bgR = data[0];
                const bgG = data[1];
                const bgB = data[2];
                
                const threshold = 40; // Color similarity threshold
                
                for (let i = 0; i < data.length; i += 4) {
                    const r = data[i];
                    const g = data[i + 1];
                    const b = data[i + 2];
                    
                    // Calculate color difference from background
                    const diff = Math.abs(r - bgR) + Math.abs(g - bgG) + Math.abs(b - bgB);
                    
                    // If similar to background color, make transparent
                    if (diff < threshold) {
                        data[i + 3] = 0; // Set alpha to 0 (transparent)
                    }
                    
                    // Also remove pure white backgrounds
                    if (r > 240 && g > 240 && b > 240) {
                        data[i + 3] = 0;
                    }
                }
                
                // Put processed image data back
                tempCtx.putImageData(imageData, 0, 0);
                
                // Calculate scaling to fit canvas
                const scale = Math.min(
                    this.drawingCanvas.width / tempCanvas.width,
                    this.drawingCanvas.height / tempCanvas.height
                );
                const x = (this.drawingCanvas.width - tempCanvas.width * scale) / 2;
                const y = (this.drawingCanvas.height - tempCanvas.height * scale) / 2;
                
                // Draw processed image to main canvas
                this.drawingCtx.drawImage(tempCanvas, x, y, tempCanvas.width * scale, tempCanvas.height * scale);
                
                // Save state for undo
                this.saveDrawingState();
            };
            img.src = e.target.result;
        };
        reader.readAsDataURL(file);
        
        // Reset file input
        event.target.value = '';
    }

    addDrawingToForest() {
        // Just add drawing to forest (static/rotating display)
        const imageData = this.drawingCtx.getImageData(0, 0, this.drawingCanvas.width, this.drawingCanvas.height);
        
        // Check if there's actually a drawing
        const pixels = imageData.data;
        let hasDrawing = false;
        for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] > 0) {
                hasDrawing = true;
                break;
            }
        }
        
        if (!hasDrawing) {
            alert('Draw something first!');
            return;
        }
        
        // Create static drawing entity at a random position
        const randomX = (Math.random() - 0.5) * 20;
        const randomZ = (Math.random() - 0.5) * 20;
        const randomY = 2 + Math.random() * 2;
        
        this.createDrawingEntity(imageData, false, new THREE.Vector3(randomX, randomY, randomZ));
        this.clearDrawingCanvas();
        this.saveDrawingsToStorage();
    }

    animateDrawing() {
        // Check if there's a selected static drawing to animate
        if (this.selectedDrawing && !this.selectedDrawing.userData.isAnimated) {
            this.makeDrawingAnimated(this.selectedDrawing);
            this.deselectDrawing();
            return;
        }
        
        // Otherwise, create from canvas
        const imageData = this.drawingCtx.getImageData(0, 0, this.drawingCanvas.width, this.drawingCanvas.height);
        
        // Check if there's actually a drawing
        const pixels = imageData.data;
        let hasDrawing = false;
        for (let i = 3; i < pixels.length; i += 4) {
            if (pixels[i] > 0) {
                hasDrawing = true;
                break;
            }
        }
        
        if (!hasDrawing) {
            alert('Draw something first, or select a drawing in the forest to animate!');
            return;
        }
        
        // Create animated drawing entity at random position
        const randomX = (Math.random() - 0.5) * 20;
        const randomZ = (Math.random() - 0.5) * 20;
        const randomY = 2 + Math.random() * 2;
        
        this.createDrawingEntity(imageData, true, new THREE.Vector3(randomX, randomY, randomZ));
        this.clearDrawingCanvas();
        this.saveDrawingsToStorage();
    }

    makeDrawingAnimated(drawing) {
        // Remove from static drawings array
        const index = this.drawings.indexOf(drawing);
        if (index > -1) {
            this.drawings.splice(index, 1);
        }
        
        // Add animation properties
        drawing.userData.isAnimated = true;
        drawing.userData.velocity = new THREE.Vector3(
            (Math.random() - 0.5) * 0.1,
            0,
            (Math.random() - 0.5) * 0.1
        );
        drawing.userData.targetY = 2 + Math.random() * 4;
        
        // Store original position for reset command
        if (!drawing.userData.originalPosition) {
            drawing.userData.originalPosition = {
                x: drawing.position.x,
                y: drawing.position.y,
                z: drawing.position.z
            };
        }
        
        // Create trail for this drawing
        if (this.enableTrails) {
            drawing.userData.trail = this.createTrailForDrawing();
            drawing.userData.trailPositions = [];
        } else {
            drawing.userData.trail = null;
            drawing.userData.trailPositions = null;
        }
        
        // Add to animated drawings array
        this.animatedObjects.push(drawing);
        
        this.saveDrawingsToStorage();
    }

    createDrawingEntity(imageData, isAnimated, position = null) {
        if (!imageData || !this.drawingCanvas) {
            return;
        }

        const offscreen = document.createElement('canvas');
        offscreen.width = imageData.width;
        offscreen.height = imageData.height;
        const ctx = offscreen.getContext('2d');
        ctx.putImageData(imageData, 0, 0);

        const texture = new THREE.CanvasTexture(offscreen);
        texture.needsUpdate = true;
        // Improve texture quality
        texture.minFilter = THREE.LinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.anisotropy = this.renderer.capabilities.getMaxAnisotropy();

        // Create a 3D entity from the drawing
        const aspect = imageData.width / imageData.height;
        const width = 4; // Larger size for better visibility
        const height = width / aspect;

        // Create 3D drawing entity with depth
        const drawingGroup = new THREE.Group();
        
        // Create multiple layers for 3D depth effect
        const layerCount = 5;
        for (let i = 0; i < layerCount; i++) {
            const geometry = new THREE.PlaneGeometry(width, height);
            const material = new THREE.MeshBasicMaterial({
                map: texture.clone(),
                transparent: true,
                side: THREE.DoubleSide,
                opacity: 1 - (i * 0.15),
                emissive: new THREE.Color(0, 0, 0),
                emissiveIntensity: 0
            });
            material.map.needsUpdate = true;
            
            const plane = new THREE.Mesh(geometry, material);
            plane.position.z = -i * 0.1; // Stack layers for depth
            drawingGroup.add(plane);
        }
        
        // Set position
        if (position) {
            drawingGroup.position.copy(position);
        } else {
            drawingGroup.position.set(0, 3, 0);
        }
        
        // Store metadata
        drawingGroup.userData.isAnimated = isAnimated;
        drawingGroup.userData.isDrawing = true;
        drawingGroup.userData.originalScale = 1;
        
        // Store original position for reset command
        drawingGroup.userData.originalPosition = {
            x: drawingGroup.position.x,
            y: drawingGroup.position.y,
            z: drawingGroup.position.z
        };
        
        // Add particle trail system if animated
        if (isAnimated) {
            // Set random movement velocity
            drawingGroup.userData.velocity = new THREE.Vector3(
                (Math.random() - 0.5) * 0.1,
                0,
                (Math.random() - 0.5) * 0.1
            );
            drawingGroup.userData.targetY = 2 + Math.random() * 4;
            
            // Create individual trail for this drawing (disabled by default)
            if (this.enableTrails) {
                drawingGroup.userData.trail = this.createTrailForDrawing();
                drawingGroup.userData.trailPositions = [];
            }
            
            // Add to animated objects
            this.animatedObjects.push(drawingGroup);
        } else {
            // Add to drawings array for static drawings
            this.drawings.push(drawingGroup);
        }
        
        this.scene.add(drawingGroup);
        return drawingGroup;
    }

    createTrailForDrawing() {
        const trailCount = 30;
        const positions = new Float32Array(trailCount * 3);
        const colors = new Float32Array(trailCount * 3);
        
        for (let i = 0; i < trailCount; i++) {
            positions[i * 3] = 0;
            positions[i * 3 + 1] = 0;
            positions[i * 3 + 2] = 0;
            
            const color = new THREE.Color().setHSL(Math.random(), 1, 0.5);
            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;
        }
        
        const trailGeometry = new THREE.BufferGeometry();
        trailGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        trailGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        
        const trailMaterial = new THREE.PointsMaterial({
            size: 0.3,
            vertexColors: true,
            transparent: true,
            opacity: 0.6,
            blending: THREE.AdditiveBlending
        });
        
        const trail = new THREE.Points(trailGeometry, trailMaterial);
        this.scene.add(trail);
        return trail;
    }

    createAvatarTrail() {
        // Particle trail that follows the avatar
        const trailCount = 50;
        const positions = new Float32Array(trailCount * 3);
        const colors = new Float32Array(trailCount * 3);
        
        for (let i = 0; i < trailCount; i++) {
            positions[i * 3] = 0;
            positions[i * 3 + 1] = 0;
            positions[i * 3 + 2] = 0;
            
            const color = new THREE.Color().setHSL(Math.random(), 1, 0.5);
            colors[i * 3] = color.r;
            colors[i * 3 + 1] = color.g;
            colors[i * 3 + 2] = color.b;
        }
        
        const trailGeometry = new THREE.BufferGeometry();
        trailGeometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        trailGeometry.setAttribute('color', new THREE.BufferAttribute(colors, 3));
        
        const trailMaterial = new THREE.PointsMaterial({
            size: 0.3,
            vertexColors: true,
            transparent: true,
            opacity: 0.6,
            blending: THREE.AdditiveBlending
        });
        
        this.avatarTrail = new THREE.Points(trailGeometry, trailMaterial);
        this.scene.add(this.avatarTrail);
        
        this.trailPositions = [];
    }


    startExploreMode() {
        // Use selected drawing, or first animated drawing, or first drawing
        let targetDrawing = this.selectedDrawing;
        
        if (!targetDrawing && this.animatedObjects.length > 0) {
            targetDrawing = this.animatedObjects[0];
        }
        
        if (!targetDrawing && this.drawings.length > 0) {
            targetDrawing = this.drawings[0];
        }
        
        if (!targetDrawing) {
            alert('Add a drawing to the forest first!');
            return;
        }

        this.avatar = targetDrawing;
        this.exploreMode = true;
        this.mouseX = 0;
        this.mouseY = 0;

        // Remove from animated objects if it was animated
        const animIndex = this.animatedObjects.indexOf(targetDrawing);
        if (animIndex > -1) {
            this.animatedObjects.splice(animIndex, 1);
            targetDrawing.userData.wasAnimated = true; // Remember it was animated
        } else {
            targetDrawing.userData.wasAnimated = false; // It was static
        }
        
        // Remove from static drawings if it was static
        const staticIndex = this.drawings.indexOf(targetDrawing);
        if (staticIndex > -1) {
            this.drawings.splice(staticIndex, 1);
        }
        
        // Stop autonomous animation while controlling
        targetDrawing.userData.isAnimated = false;

        // Set camera to third-person position
        this.camera.position.copy(targetDrawing.position);
        this.camera.position.y += 3;
        this.camera.position.z += 8;
        
        // Create trail if enabled (otherwise ensure removed)
        if (this.enableTrails) {
            if (!this.avatarTrail) {
                this.createAvatarTrail();
            }
        } else {
            if (this.avatarTrail) {
                this.scene.remove(this.avatarTrail);
                this.avatarTrail = null;
                this.trailPositions = [];
            }
        }
        
        // Show exit button, fullscreen button, and controls
        const exitBtn = document.getElementById('exit-explore');
        const fullscreenBtn = document.getElementById('fullscreen-btn');
        const controlsDiv = document.getElementById('explore-controls');
        if (exitBtn) exitBtn.style.display = 'block';
        if (fullscreenBtn) fullscreenBtn.style.display = 'block';
        if (controlsDiv) controlsDiv.style.display = 'block';
        
        // Auto-enter fullscreen on explore mode (non-blocking)
        // Use setTimeout to prevent blocking the main thread
        setTimeout(() => {
            this.enterFullscreen();
        }, 100);
        
        this.deselectDrawing();
    }

    toggleFullscreen() {
        if (!document.fullscreenElement) {
            this.enterFullscreen();
        } else {
            this.exitFullscreen();
        }
    }

    enterFullscreen() {
        const forestContainer = document.querySelector('.forest-container');
        const fullscreenBtn = document.getElementById('fullscreen-btn');
        
        if (!forestContainer) {
            console.warn('Forest container not found for fullscreen');
            return;
        }
        
        if (forestContainer.requestFullscreen) {
            forestContainer.requestFullscreen().then(() => {
                if (fullscreenBtn) {
                    fullscreenBtn.textContent = '🖥️ Exit Fullscreen';
                    fullscreenBtn.classList.add('active');
                }
            }).catch(err => {
                console.log('Fullscreen request failed (this is normal if not triggered by user):', err.message);
                // Continue without fullscreen - don't block the game
            });
        } else if (forestContainer.webkitRequestFullscreen) {
            // Safari support
            try {
                forestContainer.webkitRequestFullscreen();
                setTimeout(() => {
                    if (fullscreenBtn && document.webkitFullscreenElement) {
                        fullscreenBtn.textContent = '🖥️ Exit Fullscreen';
                        fullscreenBtn.classList.add('active');
                    }
                }, 100);
            } catch (err) {
                console.log('Webkit fullscreen failed:', err.message);
            }
        } else if (forestContainer.msRequestFullscreen) {
            // IE11 support
            try {
                forestContainer.msRequestFullscreen();
                setTimeout(() => {
                    if (fullscreenBtn && document.msFullscreenElement) {
                        fullscreenBtn.textContent = '🖥️ Exit Fullscreen';
                        fullscreenBtn.classList.add('active');
                    }
                }, 100);
            } catch (err) {
                console.log('MS fullscreen failed:', err.message);
            }
        }
    }

    exitFullscreen() {
        const fullscreenBtn = document.getElementById('fullscreen-btn');
        
        if (document.exitFullscreen) {
            document.exitFullscreen().then(() => {
                if (fullscreenBtn) {
                    fullscreenBtn.textContent = '🖥️ Fullscreen';
                    fullscreenBtn.classList.remove('active');
                }
            }).catch(err => {
                console.log('Exit fullscreen failed:', err.message);
            });
        } else if (document.webkitExitFullscreen) {
            try {
                document.webkitExitFullscreen();
                setTimeout(() => {
                    if (fullscreenBtn) {
                        fullscreenBtn.textContent = '🖥️ Fullscreen';
                        fullscreenBtn.classList.remove('active');
                    }
                }, 100);
            } catch (err) {
                console.log('Webkit exit fullscreen failed:', err.message);
            }
        } else if (document.msExitFullscreen) {
            try {
                document.msExitFullscreen();
                setTimeout(() => {
                    if (fullscreenBtn) {
                        fullscreenBtn.textContent = '🖥️ Fullscreen';
                        fullscreenBtn.classList.remove('active');
                    }
                }, 100);
            } catch (err) {
                console.log('MS exit fullscreen failed:', err.message);
            }
        }
    }

    exitExploreMode() {
        if (!this.exploreMode || !this.avatar) return;

        // Exit pointer lock if active
        if (document.pointerLockElement) {
            document.exitPointerLock();
        }

        // Return avatar to its original state (animated or static)
        if (this.avatar.userData.wasAnimated) {
            this.avatar.userData.isAnimated = true;
            this.animatedObjects.push(this.avatar);
        } else {
            this.avatar.userData.isAnimated = false;
            this.drawings.push(this.avatar);
        }
        
        // Remove avatar trail
        if (this.avatarTrail) {
            this.scene.remove(this.avatarTrail);
            this.avatarTrail = null;
        }
        this.trailPositions = [];

        // Reset camera to orbit mode with proper angle
        this.cameraAngle = 0; // Reset camera angle to prevent spinning
        this.camera.position.set(0, 8, 25);
        this.camera.lookAt(0, 2, 0);
        
        // Clear avatar reference
        this.avatar = null;
        this.exploreMode = false;
        this.mouseX = 0;
        this.mouseY = 0;

        // Exit fullscreen if active
        if (document.fullscreenElement) {
            this.exitFullscreen();
        }

        // Hide exit button, fullscreen button, and controls
        const exitBtn = document.getElementById('exit-explore');
        const fullscreenBtn = document.getElementById('fullscreen-btn');
        const controlsDiv = document.getElementById('explore-controls');
        if (exitBtn) exitBtn.style.display = 'none';
        if (fullscreenBtn) fullscreenBtn.style.display = 'none';
        if (controlsDiv) controlsDiv.style.display = 'none';

        // Save state
        this.saveDrawingsToStorage();
    }

    handleDrawingMouseDown(event) {
        const rect = this.forestCanvas.getBoundingClientRect();
        const mouse = new THREE.Vector2(
            ((event.clientX - rect.left) / rect.width) * 2 - 1,
            -((event.clientY - rect.top) / rect.height) * 2 + 1
        );

        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, this.camera);

        // Check all drawings (static and animated)
        const allDrawings = [...this.drawings, ...this.animatedObjects];
        if (this.avatar) allDrawings.push(this.avatar);

        for (let drawing of allDrawings) {
            const intersects = raycaster.intersectObjects(drawing.children, true);
            if (intersects.length > 0) {
                this.selectDrawing(drawing);
                this.isDragging = true;
                
                // Create invisible plane for dragging
                if (!this.dragPlane) {
                    const planeGeometry = new THREE.PlaneGeometry(1000, 1000);
                    planeGeometry.rotateX(-Math.PI / 2);
                    const planeMaterial = new THREE.MeshBasicMaterial({ visible: false });
                    this.dragPlane = new THREE.Mesh(planeGeometry, planeMaterial);
                    this.dragPlane.position.y = drawing.position.y;
                    this.scene.add(this.dragPlane);
                }
                this.dragPlane.position.y = drawing.position.y;
                return;
            }
        }

        // Clicked empty space - deselect
        this.deselectDrawing();
    }

    handleDrawingMouseMove(event) {
        if (!this.isDragging || !this.selectedDrawing) return;

        const rect = this.forestCanvas.getBoundingClientRect();
        const mouse = new THREE.Vector2(
            ((event.clientX - rect.left) / rect.width) * 2 - 1,
            -((event.clientY - rect.top) / rect.height) * 2 + 1
        );

        const raycaster = new THREE.Raycaster();
        raycaster.setFromCamera(mouse, this.camera);

        const intersects = raycaster.intersectObject(this.dragPlane);
        if (intersects.length > 0) {
            this.selectedDrawing.position.x = intersects[0].point.x;
            this.selectedDrawing.position.z = intersects[0].point.z;
        }
    }

    handleDrawingMouseUp(event) {
        this.isDragging = false;
    }

    handleDrawingTouchStart(event) {
        event.preventDefault();
        const touch = event.touches[0];
        const mouseEvent = new MouseEvent('mousedown', {
            clientX: touch.clientX,
            clientY: touch.clientY
        });
        this.handleDrawingMouseDown(mouseEvent);
    }

    handleDrawingTouchMove(event) {
        event.preventDefault();
        const touch = event.touches[0];
        const mouseEvent = new MouseEvent('mousemove', {
            clientX: touch.clientX,
            clientY: touch.clientY
        });
        this.handleDrawingMouseMove(mouseEvent);
    }

    handleDrawingTouchEnd(event) {
        event.preventDefault();
        this.handleDrawingMouseUp(event);
    }

    selectDrawing(drawing) {
        // Deselect previous
        this.deselectDrawing();

        this.selectedDrawing = drawing;
        
        // Add selection indicator (scale up)
        drawing.userData.originalScale = drawing.scale.x;
        drawing.scale.multiplyScalar(1.2);
        
        // Show hint and delete button
        const hint = document.getElementById('selection-hint');
        const deleteBtn = document.getElementById('delete-selected');
        if (hint) {
            hint.style.display = 'block';
        }
        if (deleteBtn) {
            deleteBtn.style.display = 'block';
        }
    }

    deselectDrawing() {
        if (this.selectedDrawing) {
            this.selectedDrawing.scale.set(1, 1, 1);
            this.selectedDrawing = null;
        }
        
        // Hide hint and delete button
        const hint = document.getElementById('selection-hint');
        const deleteBtn = document.getElementById('delete-selected');
        if (hint) {
            hint.style.display = 'none';
        }
        if (deleteBtn) {
            deleteBtn.style.display = 'none';
        }
    }

    deleteSelectedDrawing() {
        if (!this.selectedDrawing) return;

        // Remove trail if it has one
        if (this.selectedDrawing.userData.trail) {
            this.scene.remove(this.selectedDrawing.userData.trail);
        }

        // Remove from scene
        this.scene.remove(this.selectedDrawing);

        // Remove from arrays
        const staticIndex = this.drawings.indexOf(this.selectedDrawing);
        if (staticIndex > -1) {
            this.drawings.splice(staticIndex, 1);
        }
        
        const animIndex = this.animatedObjects.indexOf(this.selectedDrawing);
        if (animIndex > -1) {
            this.animatedObjects.splice(animIndex, 1);
        }

        if (this.selectedDrawing === this.avatar) {
            this.avatar = null;
            if (this.avatarTrail) {
                this.scene.remove(this.avatarTrail);
                this.avatarTrail = null;
            }
        }

        this.selectedDrawing = null;
        this.deselectDrawing();
        
        this.saveDrawingsToStorage();
    }

    checkGameMode() {
        const urlParams = new URLSearchParams(window.location.search);
        const mode = urlParams.get('mode');

        if (mode === 'load') {
            this.loadGame();
        } else if (mode === 'new') {
            // Start fresh - drawings already cleared by intro
            this.loadDrawingsFromStorage(); // Will be empty
        } else {
            // Direct access - load if available
            this.loadDrawingsFromStorage();
        }
    }

    saveGame() {
        const gameData = {
            timestamp: Date.now(),
            score: this.score,
            drawings: [],
            animatedObjects: [],
            collectibles: [],
            cameraAngle: this.cameraAngle,
            exploreMode: this.exploreMode,
            version: '1.0'
        };

        // Save drawings
        this.drawings.forEach(drawing => {
            if (drawing.children[0] && drawing.children[0].material.map) {
                const canvas = drawing.children[0].material.map.image;
                gameData.drawings.push({
                    imageData: canvas.toDataURL(),
                    position: {
                        x: drawing.position.x,
                        y: drawing.position.y,
                        z: drawing.position.z
                    },
                    rotation: drawing.rotation.y,
                    isAnimated: false
                });
            }
        });

        // Save animated objects
        this.animatedObjects.forEach(drawing => {
            if (drawing.children[0] && drawing.children[0].material.map) {
                const canvas = drawing.children[0].material.map.image;
                gameData.animatedObjects.push({
                    imageData: canvas.toDataURL(),
                    position: {
                        x: drawing.position.x,
                        y: drawing.position.y,
                        z: drawing.position.z
                    },
                    rotation: drawing.rotation.y,
                    aiCommand: drawing.userData.aiCommand || null,
                    isAnimated: true
                });
            }
        });

        // Save remaining collectibles
        this.collectibles.forEach(crystal => {
            gameData.collectibles.push({
                position: {
                    x: crystal.position.x,
                    y: crystal.position.y,
                    z: crystal.position.z
                },
                color: crystal.material.color.getHex()
            });
        });

        // Save to localStorage
        localStorage.setItem('forestGameSave', JSON.stringify(gameData));
        
        // Show confirmation
        this.showSaveNotification('Game Saved Successfully! ✅');
    }

    loadGame() {
        const savedData = localStorage.getItem('forestGameSave');
        if (!savedData) {
            console.log('No saved game found');
            return;
        }

        try {
            const gameData = JSON.parse(savedData);

            // Clear current state
            this.clearAnimatedObjects();
            this.collectibles.forEach(c => this.scene.remove(c));
            this.collectibles = [];

            // Restore score
            this.score = gameData.score || 0;
            const scoreDisplay = document.getElementById('score-display');
            if (scoreDisplay) {
                scoreDisplay.textContent = `Crystals: ${this.score}/20 ✨`;
            }

            // Restore camera angle
            this.cameraAngle = gameData.cameraAngle || 0;

            // Restore drawings
            if (gameData.drawings) {
                gameData.drawings.forEach(data => {
                    const img = new Image();
                    img.onload = () => {
                        const tempCanvas = document.createElement('canvas');
                        tempCanvas.width = img.width;
                        tempCanvas.height = img.height;
                        const tempCtx = tempCanvas.getContext('2d');
                        tempCtx.drawImage(img, 0, 0);
                        
                        const imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
                        const position = new THREE.Vector3(data.position.x, data.position.y, data.position.z);
                        
                        const drawing = this.createDrawingEntity(imageData, false, position);
                        if (drawing && data.rotation) {
                            drawing.rotation.y = data.rotation;
                        }
                    };
                    img.src = data.imageData;
                });
            }

            // Restore animated objects
            if (gameData.animatedObjects) {
                gameData.animatedObjects.forEach(data => {
                    const img = new Image();
                    img.onload = () => {
                        const tempCanvas = document.createElement('canvas');
                        tempCanvas.width = img.width;
                        tempCanvas.height = img.height;
                        const tempCtx = tempCanvas.getContext('2d');
                        tempCtx.drawImage(img, 0, 0);
                        
                        const imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
                        const position = new THREE.Vector3(data.position.x, data.position.y, data.position.z);
                        
                        const drawing = this.createDrawingEntity(imageData, true, position);
                        if (drawing) {
                            if (data.rotation) drawing.rotation.y = data.rotation;
                            if (data.aiCommand) drawing.userData.aiCommand = data.aiCommand;
                        }
                    };
                    img.src = data.imageData;
                });
            }

            // Restore collectibles
            if (gameData.collectibles) {
                gameData.collectibles.forEach(data => {
                    const geometry = new THREE.OctahedronGeometry(0.5);
                    const material = new THREE.MeshBasicMaterial({
                        color: data.color,
                        transparent: true,
                        opacity: 0.8,
                        emissive: data.color,
                        emissiveIntensity: 0.5
                    });
                    const crystal = new THREE.Mesh(geometry, material);
                    
                    crystal.position.set(data.position.x, data.position.y, data.position.z);
                    crystal.userData.rotationSpeed = 0.01 + Math.random() * 0.02;
                    crystal.userData.floatOffset = Math.random() * Math.PI * 2;
                    crystal.userData.originalY = crystal.position.y;
                    
                    this.scene.add(crystal);
                    this.collectibles.push(crystal);
                });
            }

            this.showSaveNotification('Game Loaded Successfully! ✅');
        } catch (e) {
            console.error('Failed to load game:', e);
            this.showSaveNotification('Failed to load game ❌');
        }
    }

    showSaveNotification(message) {
        const notification = document.createElement('div');
        notification.style.position = 'fixed';
        notification.style.top = '20px';
        notification.style.left = '50%';
        notification.style.transform = 'translateX(-50%) scale(0.8)';
        notification.style.background = 'linear-gradient(135deg, #11998e 0%, #38ef7d 100%)';
        notification.style.color = 'white';
        notification.style.padding = '20px 40px';
        notification.style.borderRadius = '15px';
        notification.style.fontSize = '1.2rem';
        notification.style.fontWeight = 'bold';
        notification.style.zIndex = '10000';
        notification.style.boxShadow = '0 10px 30px rgba(0,0,0,0.3)';
        notification.style.opacity = '0';
        notification.style.transition = 'all 0.3s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
        notification.textContent = message;
        
        document.body.appendChild(notification);
        
        // Animate in
        setTimeout(() => {
            notification.style.opacity = '1';
            notification.style.transform = 'translateX(-50%) scale(1)';
        }, 10);
        
        // Animate out
        setTimeout(() => {
            notification.style.opacity = '0';
            notification.style.transform = 'translateX(-50%) scale(0.8)';
            setTimeout(() => {
                if (notification.parentNode) {
                    document.body.removeChild(notification);
                }
            }, 300);
        }, 2500);
    }

    saveDrawingsToStorage() {
        const drawingsData = [];
        
        // Save static drawings
        this.drawings.forEach(drawing => {
            if (drawing.children[0] && drawing.children[0].material.map) {
                const canvas = drawing.children[0].material.map.image;
                drawingsData.push({
                    imageData: canvas.toDataURL(),
                    position: {
                        x: drawing.position.x,
                        y: drawing.position.y,
                        z: drawing.position.z
                    },
                    isAnimated: false
                });
            }
        });
        
        // Save animated drawings
        this.animatedObjects.forEach(drawing => {
            if (drawing.children[0] && drawing.children[0].material.map) {
                const canvas = drawing.children[0].material.map.image;
                drawingsData.push({
                    imageData: canvas.toDataURL(),
                    position: {
                        x: drawing.position.x,
                        y: drawing.position.y,
                        z: drawing.position.z
                    },
                    isAnimated: true
                });
            }
        });
        
        localStorage.setItem('forestDrawings', JSON.stringify(drawingsData));
    }

    loadDrawingsFromStorage() {
        // Only load simple drawings, not full game state
        // Full game state is loaded via loadGame()
        const saved = localStorage.getItem('forestDrawings');
        if (!saved) return;
        
        try {
            const drawingsData = JSON.parse(saved);
            drawingsData.forEach(data => {
                const img = new Image();
                img.onload = () => {
                    const tempCanvas = document.createElement('canvas');
                    tempCanvas.width = img.width;
                    tempCanvas.height = img.height;
                    const tempCtx = tempCanvas.getContext('2d');
                    tempCtx.drawImage(img, 0, 0);
                    
                    const imageData = tempCtx.getImageData(0, 0, tempCanvas.width, tempCanvas.height);
                    const position = new THREE.Vector3(data.position.x, data.position.y, data.position.z);
                    
                    this.createDrawingEntity(imageData, data.isAnimated, position);
                };
                img.src = data.imageData;
            });
        } catch (e) {
            console.error('Failed to load drawings:', e);
        }
    }

    clearAnimatedObjects() {
        // Clear all static drawings
        this.drawings.forEach(drawing => {
            this.scene.remove(drawing);
        });
        this.drawings = [];
        
        // Clear all animated drawings and their trails
        this.animatedObjects.forEach(drawing => {
            if (drawing.userData.trail) {
                this.scene.remove(drawing.userData.trail);
            }
            this.scene.remove(drawing);
        });
        this.animatedObjects = [];

        if (this.avatar) {
            this.scene.remove(this.avatar);
            this.avatar = null;
        }
        
        if (this.avatarTrail) {
            this.scene.remove(this.avatarTrail);
            this.avatarTrail = null;
        }

        this.exploreMode = false;
        this.animatedMode = false;
        this.selectedDrawing = null;
        this.lastDrawingTexture = null;
        this.trailPositions = [];
        this.score = 0;
        
        // Update score display
        const scoreDisplay = document.getElementById('score-display');
        if (scoreDisplay) {
            scoreDisplay.textContent = 'Crystals: 0/20 ✨';
        }
        
        this.deselectDrawing();
        
        // Clear localStorage
        localStorage.removeItem('forestDrawings');
    }

    animate() {
        requestAnimationFrame(() => this.animate());
        
        // FPS monitoring
        this.frameCount++;
        const now = Date.now();
        if (now - this.lastFPSCheck >= 1000) {
            this.currentFPS = this.frameCount;
            this.frameCount = 0;
            this.lastFPSCheck = now;
            
            // Adaptive quality (reduce particle count if FPS drops below 30)
            if (this.currentFPS < 30 && this.dustParticles && this.dustParticles.length > 30) {
                // Remove some dust particles for performance
                for (let i = 0; i < 10; i++) {
                    const dust = this.dustParticles.pop();
                    if (dust) this.scene.remove(dust.mesh);
                }
            }
        }
        
        // Always render, but only update if not paused
        if (this.animationPaused) {
            this.renderer.render(this.scene, this.camera);
            return;
        }
        
        const time = Date.now() * 0.001;
        
        // Real-time Day/Night cycle
        let dayIntensity;
        if (this.useRealTime) {
            const now = new Date();
            const hours = now.getHours();
            const minutes = now.getMinutes();
            const timeInHours = hours + minutes / 60;
            
            // Map 0-24 hours to day intensity
            // 6am = sunrise (0), 12pm = noon (1), 6pm = sunset (0), 12am = midnight (0)
            if (timeInHours >= 6 && timeInHours < 18) {
                // Daytime (6am to 6pm)
                const dayProgress = (timeInHours - 6) / 12;
                dayIntensity = Math.sin(dayProgress * Math.PI);
            } else {
                // Nighttime
                dayIntensity = 0.1; // Very dim at night
            }
        } else {
            // Simulated cycle
            this.dayNightCycle += 0.0005;
            dayIntensity = (Math.sin(this.dayNightCycle) + 1) / 2;
        }
        this.scene.background = new THREE.Color().setHSL(0.6, 0.3, 0.1 + dayIntensity * 0.3);
        if (this.scene.fog) {
            this.scene.fog.color = this.scene.background;
        }
        
        // Animate fireflies
        if (this.fireflies) {
            this.fireflies.forEach(fireflyData => {
                // Move firefly
                fireflyData.group.position.add(fireflyData.velocity);
                
                // Bounce off boundaries
                if (Math.abs(fireflyData.group.position.x) > 50) {
                    fireflyData.velocity.x *= -1;
                }
                if (Math.abs(fireflyData.group.position.z) > 50) {
                    fireflyData.velocity.z *= -1;
                }
                if (fireflyData.group.position.y < 0.5 || fireflyData.group.position.y > 6) {
                    fireflyData.velocity.y *= -1;
                }
                
                // Gentle floating motion
                fireflyData.group.position.y += Math.sin(time * fireflyData.flickerSpeed + fireflyData.flickerPhase) * 0.01;
                
                // Flicker effect
                fireflyData.flickerPhase += fireflyData.flickerSpeed;
                const flickerIntensity = 0.4 + Math.sin(fireflyData.flickerPhase) * 0.3;
                fireflyData.group.children[1].intensity = flickerIntensity * (1 - dayIntensity * 0.7);
                fireflyData.group.children[0].material.opacity = 0.5 + flickerIntensity * 0.4;
            });
        }
        
        // Animate falling leaves
        if (this.fallingLeaves) {
            this.fallingLeaves.forEach(leafData => {
                // Fall down
                leafData.mesh.position.y -= leafData.fallSpeed;
                
                // Sway side to side
                leafData.mesh.position.x = leafData.startX + Math.sin(time * leafData.swaySpeed) * leafData.swayAmount;
                
                // Rotate
                leafData.mesh.rotation.x += leafData.rotationSpeed.x;
                leafData.mesh.rotation.y += leafData.rotationSpeed.y;
                leafData.mesh.rotation.z += leafData.rotationSpeed.z;
                
                // Reset when hits ground
                if (leafData.mesh.position.y < 0) {
                    leafData.mesh.position.y = 10 + Math.random() * 5;
                    leafData.mesh.position.x = (Math.random() - 0.5) * 100;
                    leafData.mesh.position.z = (Math.random() - 0.5) * 100;
                    leafData.startX = leafData.mesh.position.x;
                }
            });
        }
        
        // Animate wind swaying on trees and vegetation
        this.windTime += 0.01;
        if (this.swayingObjects) {
            this.swayingObjects.forEach(obj => {
                const sway = Math.sin(this.windTime * obj.userData.swaySpeed) * obj.userData.swayAmount * this.windStrength;
                obj.rotation.z = obj.userData.originalRotation.z + sway;
            });
        }
        
        // Animate butterflies
        if (this.butterflies) {
            this.butterflies.forEach(butterflyData => {
                // Wing flapping
                butterflyData.flapPhase += butterflyData.flapSpeed;
                const flapAngle = Math.sin(butterflyData.flapPhase) * 0.5;
                butterflyData.leftWing.rotation.y = Math.PI / 6 + flapAngle;
                butterflyData.rightWing.rotation.y = -Math.PI / 6 - flapAngle;
                
                // Butterfly flight path (figure-8 pattern)
                butterflyData.pathPhase += 0.01;
                butterflyData.velocity.x = Math.sin(butterflyData.pathPhase) * 0.02;
                butterflyData.velocity.z = Math.sin(butterflyData.pathPhase * 2) * 0.02;
                butterflyData.velocity.y = Math.cos(butterflyData.pathPhase * 1.5) * 0.01;
                
                butterflyData.group.position.add(butterflyData.velocity);
                
                // Keep butterflies in bounds
                if (Math.abs(butterflyData.group.position.x) > 50) {
                    butterflyData.pathPhase += Math.PI;
                }
                if (Math.abs(butterflyData.group.position.z) > 50) {
                    butterflyData.pathPhase += Math.PI;
                }
                if (butterflyData.group.position.y < 0.5 || butterflyData.group.position.y > 5) {
                    butterflyData.group.position.y = 2;
                }
                
                // Face movement direction
                const moveDir = butterflyData.velocity.clone().normalize();
                if (moveDir.length() > 0) {
                    butterflyData.group.rotation.y = Math.atan2(moveDir.x, moveDir.z);
                }
            });
        }
        
        // Animate dust particles
        if (this.dustParticles) {
            this.dustParticles.forEach(dustData => {
                // Move dust
                dustData.mesh.position.add(dustData.velocity);
                
                // Add floating motion
                dustData.floatPhase += dustData.floatSpeed;
                dustData.mesh.position.y += Math.sin(dustData.floatPhase) * 0.005;
                
                // Wrap around boundaries
                if (Math.abs(dustData.mesh.position.x) > 60) {
                    dustData.mesh.position.x *= -1;
                }
                if (Math.abs(dustData.mesh.position.z) > 60) {
                    dustData.mesh.position.z *= -1;
                }
                if (dustData.mesh.position.y < 0 || dustData.mesh.position.y > 12) {
                    dustData.mesh.position.y = Math.random() * 10;
                }
                
                // Fade based on distance from camera
                const distToCamera = dustData.mesh.position.distanceTo(this.camera.position);
                dustData.mesh.material.opacity = Math.max(0, 0.2 - distToCamera * 0.01);
            });
        }
        
        // Animate collectibles with enhanced effects
        this.collectibles.forEach(crystal => {
            crystal.rotation.x += crystal.userData.rotationSpeed;
            crystal.rotation.y += crystal.userData.rotationSpeed * 1.5;
            crystal.position.y = crystal.userData.originalY + Math.sin(time * 2 + crystal.userData.floatOffset) * 0.3;
            
            // Animate glow ring
            if (crystal.userData.ring) {
                crystal.userData.ring.rotation.z += 0.02;
                crystal.userData.ring.material.opacity = 0.2 + Math.sin(time * 3 + crystal.userData.floatOffset) * 0.15;
            }
        });
        
        if (this.exploreMode && this.avatar) {
            const speed = 0.35; // Natural, responsive movement speed
            const direction = new THREE.Vector3();
            
            // Add velocity for smoother movement
            if (!this.avatar.userData.velocity) {
                this.avatar.userData.velocity = new THREE.Vector3();
            }
            
            // Calculate movement direction based on camera rotation
            const forward = new THREE.Vector3(
                -Math.sin(this.mouseX),
                0,
                -Math.cos(this.mouseX)
            );
            const right = new THREE.Vector3(
                Math.cos(this.mouseX),
                0,
                -Math.sin(this.mouseX)
            );
            
            // WASD for camera rotation (look around) - natural speed
            const lookSpeed = 0.04; // Natural look speed
            if (this.keys['w']) {
                this.mouseY -= lookSpeed; // Look down
                this.mouseY = Math.max(-Math.PI / 3, this.mouseY); // Limit down
            }
            if (this.keys['s']) {
                this.mouseY += lookSpeed; // Look up
                this.mouseY = Math.min(Math.PI / 3, this.mouseY); // Limit up
            }
            if (this.keys['a']) {
                this.mouseX += lookSpeed; // Look left (rotate camera right around avatar)
            }
            if (this.keys['d']) {
                this.mouseX -= lookSpeed; // Look right (rotate camera left around avatar)
            }
            
            // Zoom controls (1 = zoom in, 2 = zoom out)
            if (this.keys['1']) {
                this.targetZoom = Math.max(0.5, this.targetZoom - 0.02); // Zoom in (min 0.5x)
            }
            if (this.keys['2']) {
                this.targetZoom = Math.min(2.0, this.targetZoom + 0.02); // Zoom out (max 2.0x)
            }
            
            // Smooth zoom interpolation
            this.zoomLevel += (this.targetZoom - this.zoomLevel) * 0.1;
            
            // Arrow keys for movement
            let isMoving = false;
            if (this.keys['arrowup']) {
                direction.sub(forward);
                isMoving = true;
            }
            if (this.keys['arrowdown']) {
                direction.add(forward);
                isMoving = true;
            }
            if (this.keys['arrowleft']) {
                direction.add(right);
                isMoving = true;
            }
            if (this.keys['arrowright']) {
                direction.sub(right);
                isMoving = true;
            }
            if (this.keys[' ']) {
                this.avatar.position.y += speed * 0.8; // Faster vertical movement
                isMoving = true;
            }
            if (this.keys['shift']) {
                this.avatar.position.y -= speed * 0.8; // Faster vertical movement
                isMoving = true;
            }
            
            // Quick acceleration and deceleration for responsive feel
            if (direction.length() > 0) {
                direction.normalize().multiplyScalar(speed);
                // Fast velocity interpolation for responsive movement
                this.avatar.userData.velocity.lerp(direction, 0.3);
            } else {
                // Quick deceleration when no input
                this.avatar.userData.velocity.multiplyScalar(0.75);
            }
            
            // Apply velocity to position
            this.avatar.position.add(this.avatar.userData.velocity);
            
            // Expanded bounds for infinite exploration
            this.avatar.position.x = Math.max(-500, Math.min(500, this.avatar.position.x));
            this.avatar.position.z = Math.max(-500, Math.min(500, this.avatar.position.z));
            this.avatar.position.y = Math.max(1.5, Math.min(50, this.avatar.position.y));
            
            // Realistic floating/bobbing effect with smooth transitions
            const bobIntensity = isMoving ? 0.15 : 0.06;
            const bobSpeed = isMoving ? 6 : 3;
            this.avatar.children[0].position.y = Math.sin(time * bobSpeed) * bobIntensity;
            
            // Subtle, smooth rotation for all layers
            this.avatar.children.forEach((layer, i) => {
                if (i < 5) { // Only the drawing layers
                    layer.rotation.z = Math.sin(time * 2 + i * 0.3) * 0.05; // Gentler rotation
                }
            });
            
            // Update particle trail
            if (this.avatarTrail && isMoving) {
                this.trailPositions.unshift({
                    x: this.avatar.position.x + (Math.random() - 0.5) * 0.8,
                    y: this.avatar.position.y + (Math.random() - 0.5) * 0.8,
                    z: this.avatar.position.z + (Math.random() - 0.5) * 0.8
                });
                
                if (this.trailPositions.length > 50) {
                    this.trailPositions.pop();
                }
                
                const positions = this.avatarTrail.geometry.attributes.position.array;
                for (let i = 0; i < this.trailPositions.length; i++) {
                    if (this.trailPositions[i]) {
                        positions[i * 3] = this.trailPositions[i].x;
                        positions[i * 3 + 1] = this.trailPositions[i].y;
                        positions[i * 3 + 2] = this.trailPositions[i].z;
                    }
                }
                this.avatarTrail.geometry.attributes.position.needsUpdate = true;
            }
            
            // Check for collectible collisions
            for (let i = this.collectibles.length - 1; i >= 0; i--) {
                const crystal = this.collectibles[i];
                const distance = this.avatar.position.distanceTo(crystal.position);
                
                if (distance < 3) {
                    // Store crystal data before removal
                    const crystalPosition = crystal.position.clone();
                    const crystalColor = crystal.children[0].material.color.clone();
                    
                    // Properly dispose of crystal resources to prevent memory leak and freeze
                    crystal.children.forEach(child => {
                        if (child.geometry) child.geometry.dispose();
                        if (child.material) child.material.dispose();
                    });
                    
                    // Remove crystal from scene and array
                    this.scene.remove(crystal);
                    this.collectibles.splice(i, 1);
                    this.score++;
                    
                    // Update score display
                    const scoreDisplay = document.getElementById('score-display');
                    if (scoreDisplay) {
                        scoreDisplay.textContent = `Crystals: ${this.score}/20 ✨`;
                        scoreDisplay.style.transform = 'scale(1.3)';
                        setTimeout(() => {
                            scoreDisplay.style.transform = 'scale(1)';
                        }, 200);
                    }
                    
                    // Visual feedback - create explosion effect (deferred to next frame)
                    requestAnimationFrame(() => {
                        this.createCollectionEffect(crystalPosition, crystalColor);
                    });
                    
                    console.log(`✨ Crystal collected! Score: ${this.score}/20`);
                    
                    if (this.collectibles.length === 0) {
                        // Show non-blocking victory message (deferred)
                        setTimeout(() => {
                            this.showVictoryMessage();
                        }, 100);
                    }
                }
            }
            
            // Third-person camera behind avatar with dynamic positioning and zoom
            const baseDistance = 8 * this.zoomLevel; // Apply zoom
            const baseHeight = 3;
            
            // Adjust camera distance and height based on avatar height
            const heightFactor = Math.max(0, (this.avatar.position.y - 2) / 10); // 0 to 1 based on height
            const cameraDistance = baseDistance + (heightFactor * 4 * this.zoomLevel); // Increase distance when flying high
            const cameraHeight = baseHeight + (heightFactor * 5); // Increase height when flying high
            
            // Calculate camera position behind and above avatar with vertical rotation
            const horizontalDistance = cameraDistance * Math.cos(this.mouseY);
            const targetCameraX = this.avatar.position.x - Math.sin(this.mouseX) * horizontalDistance;
            const targetCameraZ = this.avatar.position.z - Math.cos(this.mouseX) * horizontalDistance;
            const targetCameraY = this.avatar.position.y + cameraHeight + (cameraDistance * Math.sin(this.mouseY));
            
            // Responsive camera follow with natural feel
            const smoothFactor = 0.15; // More responsive for natural feel
            this.camera.position.x += (targetCameraX - this.camera.position.x) * smoothFactor;
            this.camera.position.z += (targetCameraZ - this.camera.position.z) * smoothFactor;
            this.camera.position.y += (targetCameraY - this.camera.position.y) * smoothFactor;
            
            // Look at avatar with slight upward offset for better view
            const lookAtY = this.avatar.position.y + (heightFactor * 2);
            this.camera.lookAt(
                this.avatar.position.x,
                lookAtY,
                this.avatar.position.z
            );
            
            // Smooth avatar rotation towards movement direction
            if (this.avatar.userData.velocity.length() > 0.01) {
                const targetRotation = Math.atan2(this.avatar.userData.velocity.x, this.avatar.userData.velocity.z);
                // Natural rotation interpolation
                let rotationDiff = targetRotation - this.avatar.rotation.y;
                // Handle rotation wrapping
                while (rotationDiff > Math.PI) rotationDiff -= Math.PI * 2;
                while (rotationDiff < -Math.PI) rotationDiff += Math.PI * 2;
                this.avatar.rotation.y += rotationDiff * 0.15; // More responsive rotation
            }
        } else {
            // Smooth orbit camera when not in explore mode
            this.cameraAngle += 0.0005; // Even slower for cinematic effect
            this.camera.position.x = Math.cos(this.cameraAngle) * 25;
            this.camera.position.z = Math.sin(this.cameraAngle) * 25;
            this.camera.position.y = 8 + Math.sin(this.cameraAngle * 2) * 0.5; // Gentle vertical movement
            this.camera.lookAt(0, 2, 0);
            
            // Animate all static drawings with smooth rotation
            this.drawings.forEach(drawing => {
                drawing.rotation.y += 0.003; // Ultra-smooth rotation
            });

            // Animate all animated drawings
            this.animatedObjects.forEach(drawing => {
                if (drawing.userData.isAnimated) {
                    // Check for AI commands
                    if (drawing.userData.aiCommand) {
                        this.executeAIBehavior(drawing, time);
                    } else {
                        // Enhanced autonomous floating behavior
                        const velocity = drawing.userData.velocity;
                        
                        // Smooth sine wave movement for floating effect
                        const floatSpeed = 0.5;
                        const floatAmplitude = 0.03;
                        velocity.x += Math.sin(time * floatSpeed + drawing.position.x) * floatAmplitude;
                        velocity.z += Math.cos(time * floatSpeed + drawing.position.z) * floatAmplitude;
                        
                        // Apply damping for smooth deceleration
                        velocity.x *= 0.98;
                        velocity.z *= 0.98;
                        
                        // Keep minimum movement
                        const minSpeed = 0.02;
                        if (Math.abs(velocity.x) < minSpeed) velocity.x += (Math.random() - 0.5) * 0.01;
                        if (Math.abs(velocity.z) < minSpeed) velocity.z += (Math.random() - 0.5) * 0.01;
                        
                        // Apply velocity with smooth interpolation
                        drawing.position.x += velocity.x;
                        drawing.position.z += velocity.z;
                        
                        // Smooth boundary bounce with gradual turn
                        const boundary = 15;
                        const turnSpeed = 0.1;
                        if (Math.abs(drawing.position.x) > boundary) {
                            velocity.x += -Math.sign(drawing.position.x) * turnSpeed;
                        }
                        if (Math.abs(drawing.position.z) > boundary) {
                            velocity.z += -Math.sign(drawing.position.z) * turnSpeed;
                        }
                        
                        // Smooth floating up and down with sine wave
                        const baseHeight = 3;
                        const floatHeight = 2;
                        const floatCycle = time * 0.8 + drawing.position.x;
                        const targetY = baseHeight + Math.sin(floatCycle) * floatHeight;
                        drawing.position.y += (targetY - drawing.position.y) * 0.05;
                        
                        // Smooth rotation based on movement direction
                        const targetRotation = Math.atan2(velocity.x, velocity.z);
                        drawing.rotation.y += (targetRotation - drawing.rotation.y) * 0.05;
                        
                        // Gentle bobbing animation
                        if (drawing.children[0]) {
                            drawing.children[0].position.y = Math.sin(time * 2) * 0.15;
                            drawing.children[0].rotation.z = Math.sin(time * 1.5) * 0.1;
                        }
                    }
                    
                    // Update trail with smooth interpolation
                    if (drawing.userData.trail && drawing.userData.trailPositions) {
                        // Add current position to trail
                        drawing.userData.trailPositions.unshift({
                            x: drawing.position.x,
                            y: drawing.position.y,
                            z: drawing.position.z
                        });
                        
                        // Maintain trail length
                        const maxTrailLength = 40;
                        if (drawing.userData.trailPositions.length > maxTrailLength) {
                            drawing.userData.trailPositions.pop();
                        }
                        
                        // Update trail geometry with smooth positions
                        const positions = drawing.userData.trail.geometry.attributes.position.array;
                        const colors = drawing.userData.trail.geometry.attributes.color.array;
                        
                        for (let i = 0; i < drawing.userData.trailPositions.length; i++) {
                            if (drawing.userData.trailPositions[i]) {
                                // Set position
                                positions[i * 3] = drawing.userData.trailPositions[i].x;
                                positions[i * 3 + 1] = drawing.userData.trailPositions[i].y;
                                positions[i * 3 + 2] = drawing.userData.trailPositions[i].z;
                                
                                // Fade out trail with distance
                                const alpha = 1 - (i / drawing.userData.trailPositions.length);
                                colors[i * 3] = 0.5 + alpha * 0.5;
                                colors[i * 3 + 1] = 0.3 + alpha * 0.7;
                                colors[i * 3 + 2] = 1.0;
                            }
                        }
                        
                        drawing.userData.trail.geometry.attributes.position.needsUpdate = true;
                        drawing.userData.trail.geometry.attributes.color.needsUpdate = true;
                    }
                }
            });
        }

        this.renderer.render(this.scene, this.camera);
    }
}

// Initialize the application when DOM is loaded
document.addEventListener('DOMContentLoaded', () => {
    new DrawAnimateForest();
});
