export default class SkinCache {
    // Start with empty categories and ID ranges
    static categories = {};
    static categoryRanges = {};
    static supabaseSkins = []; // Skins from Supabase bucket
    static supabaseIdOffset = 200; // Reserve numeric IDs in byte range for Supabase skins
    static supabaseIdMap = new Map(); // id -> skin
    static supabaseNameToId = new Map();

    // Hidden legendary skins: not in the picker, only worn by secret nicknames (ids 151-160)
    static legendary = [
        { id: 151, name: "Galaxy" }, { id: 152, name: "Inferno" }, { id: 153, name: "Glacier" },
        { id: 154, name: "Aurum" }, { id: 155, name: "Circuit" }, { id: 156, name: "Dragon" },
        { id: 157, name: "Plasma" }, { id: 158, name: "Eclipse" }, { id: 159, name: "Toxic" },
        { id: 160, name: "Iris" },
        // Subscriber pack (ids 161-165)
        { id: 161, name: "Aurora" }, { id: 162, name: "Obsidian" }, { id: 163, name: "Prism" },
        { id: 164, name: "Tempest" }, { id: 165, name: "Royal" },
        // Supporter pack (ids 166-170)
        { id: 166, name: "Sakura" }, { id: 167, name: "Abyss" }, { id: 168, name: "Synthwave" },
        { id: 169, name: "Emerald" }, { id: 170, name: "Halo" },
        // Welcome gift: whoever logs in with Discord (id 171)
        { id: 171, name: "Hearth" },
        // Country flags open to everybody (ids 172-199)
        { id: 172, name: "Portugal" },
        { id: 173, name: "Espanha" },
        { id: 174, name: "Mexico" },
        { id: 175, name: "Colombia" },
        { id: 176, name: "Peru" },
        { id: 177, name: "Uruguai" },
        { id: 178, name: "Paraguai" },
        { id: 179, name: "Venezuela" },
        { id: 180, name: "Bolivia" },
        { id: 181, name: "Equador" },
        { id: 182, name: "Holanda" },
        { id: 183, name: "Polonia" },
        { id: 184, name: "Noruega" },
        { id: 185, name: "Dinamarca" },
        { id: 186, name: "Finlandia" },
        { id: 187, name: "Austria" },
        { id: 188, name: "India" },
        { id: 189, name: "Indonesia" },
        { id: 190, name: "Egito" },
        { id: 191, name: "Nigeria" },
        { id: 192, name: "Australia" },
        { id: 193, name: "Nova_Zelandia" },
        { id: 194, name: "Romenia" },
        { id: 195, name: "Hungria" },
        { id: 196, name: "Bulgaria" },
        { id: 197, name: "Cuba" },
        { id: 198, name: "Costa_Rica" },
        { id: 199, name: "Filipinas" },
        // Level rewards: level L unlocks skin id 16 + L (ids 17-56)
        { id: 17, name: "Nivel_01" },
        { id: 18, name: "Nivel_02" },
        { id: 19, name: "Nivel_03" },
        { id: 20, name: "Nivel_04" },
        { id: 21, name: "Nivel_05" },
        { id: 22, name: "Nivel_06" },
        { id: 23, name: "Nivel_07" },
        { id: 24, name: "Nivel_08" },
        { id: 25, name: "Nivel_09" },
        { id: 26, name: "Nivel_10" },
        { id: 27, name: "Nivel_11" },
        { id: 28, name: "Nivel_12" },
        { id: 29, name: "Nivel_13" },
        { id: 30, name: "Nivel_14" },
        { id: 31, name: "Nivel_15" },
        { id: 32, name: "Nivel_16" },
        { id: 33, name: "Nivel_17" },
        { id: 34, name: "Nivel_18" },
        { id: 35, name: "Nivel_19" },
        { id: 36, name: "Nivel_20" },
        { id: 37, name: "Nivel_21" },
        { id: 38, name: "Nivel_22" },
        { id: 39, name: "Nivel_23" },
        { id: 40, name: "Nivel_24" },
        { id: 41, name: "Nivel_25" },
        { id: 42, name: "Nivel_26" },
        { id: 43, name: "Nivel_27" },
        { id: 44, name: "Nivel_28" },
        { id: 45, name: "Nivel_29" },
        { id: 46, name: "Nivel_30" },
        { id: 47, name: "Nivel_31" },
        { id: 48, name: "Nivel_32" },
        { id: 49, name: "Nivel_33" },
        { id: 50, name: "Nivel_34" },
        { id: 51, name: "Nivel_35" },
        { id: 52, name: "Nivel_36" },
        { id: 53, name: "Nivel_37" },
        { id: 54, name: "Nivel_38" },
        { id: 55, name: "Nivel_39" },
        { id: 56, name: "Nivel_40" },
        // Season skins (Natal 2026), earned with season points: ids 57-60
        { id: 57, name: "Natal_01" },
        { id: 58, name: "Natal_02" },
        { id: 59, name: "Natal_03" },
        { id: 60, name: "Natal_04" },
        { id: 61, name: "Carnaval_01" },
        { id: 62, name: "Carnaval_02" },
        { id: 63, name: "Carnaval_03" },
        { id: 64, name: "Carnaval_04" },
        { id: 65, name: "Pascoa_01" },
        { id: 66, name: "Pascoa_02" },
        { id: 67, name: "Pascoa_03" },
        { id: 68, name: "Pascoa_04" },
        { id: 69, name: "Junina_01" },
        { id: 70, name: "Junina_02" },
        { id: 71, name: "Junina_03" },
        { id: 72, name: "Junina_04" },
        { id: 73, name: "Halloween_01" },
        { id: 74, name: "Halloween_02" },
        { id: 75, name: "Halloween_03" },
        { id: 76, name: "Halloween_04" }
    ];

    // Flag skins redrawn in code (waving cloth + gloss). Same names as the Supabase files, so ids and
    // unlocked skins do not change; the local art replaces the old picture when it exists.
    static localFlagNames = new Set(["Brazil", "Reino Unido", "Alemanha", "Franca", "Italia", "Irlanda", "Belgica", "lituania", "Luxemburgo", "Monaco", "Ucrania", "ussia", "Suecia", "Suica", "Japao", "Canada", "China", "Turquia", "Russia", "Argentina", "Armenia", "Chile", "Catar", "Iraque", "Coreia do Sul", "Eua"]);

    static applyLocalSkinArt (skins) {
        if (!Array.isArray(skins)) return skins;
        return skins.map((skin) => (skin && this.localFlagNames.has(skin.name)
            ? { ...skin, url: `./assets/skins/flags/${encodeURIComponent(skin.name)}.webp` }
            : skin));
    }

    static cache = new Map();
    static localStorageSkinDataKey = "skinData";
    static supabaseSkinsKey = "supabaseSkins";

    // Initialize categories and ID ranges from localStorage if available
    static initializeFromLocalStorage () {
        try {
            const storedData = localStorage.getItem(this.localStorageSkinDataKey);
            if (storedData) {
                this.categories = JSON.parse(storedData);
                this._initializeCategoryRanges();
                console.log('Categories initialized from localStorage.');
            } else {
                console.log('No skin data found in localStorage.');
            }
            
            // Load Supabase skins from localStorage
            const supabaseData = localStorage.getItem(this.supabaseSkinsKey);
            if (supabaseData) {
                const parsed = this.applyLocalSkinArt(JSON.parse(supabaseData));
                this.supabaseSkins = parsed;
                this.supabaseIdMap.clear();
                this.supabaseNameToId.clear();
                parsed.forEach(s => {
                    if (s.numericId !== undefined) {
                        this.supabaseIdMap.set(s.numericId, s);
                    }
                    this.supabaseNameToId.set(s.name, s.numericId ?? s.id);
                });
                console.log('Supabase skins loaded from localStorage:', this.supabaseSkins.length);
            }
        } catch (error) {
            console.error('Error initializing categories from localStorage:', error);
        }
    }

    // Function to set all skins in the categories and store their ranges
    static setSkinData (skinData) {
        try {
            // Populate categories with the new skin data
            this.categories = {
                default: skinData.default || [],
                veteran: skinData.veteran || [],
                premium: skinData.premium || [],
            };

            // Initialize category ranges based on the skin data
            this._initializeCategoryRanges();

            // Save skin data to localStorage
            localStorage.setItem(this.localStorageSkinDataKey, JSON.stringify(this.categories));

            console.log('All skins have been set and stored.');
        } catch (error) {
            console.error('Error setting all skins:', error);
        }
    }

    // Initialize category ranges based on skin data
    static _initializeCategoryRanges () {
        this.categoryRanges = {};

        for (const category in this.categories) {
            const skins = this.categories[category];
            if (skins.length > 0) {
                this.categoryRanges[category] = {
                    firstId: skins[0].id,
                    lastId: skins[skins.length - 1].id,
                };
            }
        }
    }

    // Function to get the category based on ID
    static _getCategoryById (id) {
        if ((id >= 17 && id <= 76) || (id >= 151 && id <= 199)) return 'legendary';
        for (const category in this.categoryRanges) {
            const { firstId, lastId } = this.categoryRanges[category];
            if (id >= firstId && id <= lastId) {
                return category;
            }
        }
        return 'premium'; // default category if not found
    }

    // Get skin data by category and ID
    static _getSkinData (category, id) {
        const skins = category === 'legendary' ? SkinCache.legendary : SkinCache.categories[category];
        const index = skins.findIndex(skin => skin.id === id);  // Find the index based on the id
        const skin = skins[index];

        if (skin && skin.name) {
            return {
                path: `assets/skins/${category}/${skin.name}.webp`,
            };
        }
        return null;
    }

    static getAllSkinsByCategory(category) {
        try {
            if (this.categories[category]) {
                return this.categories[category];
            } else {
                console.error(`Category ${category} does not exist.`);
                return [];
            }
        } catch (error) {
            console.error('Error fetching skin data by category:', error);
            return [];
        }
    }

    // Set Supabase skins
    static setSupabaseSkins(skins) {
        // Assign stable numeric IDs in the 200+ range so they fit in the 1-byte protocol
        const skinsWithIds = this.applyLocalSkinArt(skins).map((skin, idx) => {
            const numericId = this.supabaseIdOffset + idx; // 200,201,...
            if (numericId > 255) {
                console.warn('Supabase skin ID overflow: truncating list at byte limit');
            }
            return { ...skin, numericId };
        }).filter(s => s.numericId <= 255);

        this.supabaseSkins = skinsWithIds;
        this.supabaseIdMap.clear();
        this.supabaseNameToId.clear();
        skinsWithIds.forEach((skin) => {
            this.supabaseIdMap.set(skin.numericId, skin);
            this.supabaseNameToId.set(skin.name, skin.numericId);
        });

        localStorage.setItem(this.supabaseSkinsKey, JSON.stringify(skinsWithIds));
        console.log('Supabase skins cached:', skinsWithIds.length);
    }

    // Get all Supabase skins
    static getSupabaseSkins() {
        return this.supabaseSkins;
    }

    // Get skin by ID (supports both old system and Supabase skins)
    static async getSkinById(id) {
        // Check cache first
        if (this.cache.has(id)) {
            return this.cache.get(id);
        }
        
        // Check if it's a Supabase skin (by name string)
        if (typeof id === 'string') {
            const supabaseSkin = this.supabaseSkins.find(s => s.name === id || s.id === id);
            if (supabaseSkin) {
                // Load image from URL
                const image = await this._fetchImage(supabaseSkin.url);
                const cached = { image, url: supabaseSkin.url, name: supabaseSkin.name };
                this.cache.set(id, cached);
                return cached;
            }
        }
        
        // Check numeric ID for Supabase skins
        if (typeof id === 'number' && id >= this.supabaseIdOffset) {
            const supabaseSkin = this.supabaseIdMap.get(id) || this.supabaseSkins.find(s => s.numericId === id);
            if (supabaseSkin) {
                const image = await this._fetchImage(supabaseSkin.url);
                const cached = { image, url: supabaseSkin.url, name: supabaseSkin.name };
                this.cache.set(id, cached);
                return cached;
            }
        }
        
        // Fallback to old system for numeric IDs
        if (typeof id === 'number') {
            return await this.getSkin(id);
        }
        
        return null;
    }

    // Get skin by name (for Supabase skins)
    static async getSkinByName(name) {
        if (!name) return null;
        
        // Check cache first
        if (this.cache.has(name)) {
            const cached = this.cache.get(name);
            // Verify the image is still valid (not garbage collected)
            if (cached && cached.image && cached.image.complete && cached.image.naturalWidth > 0) {
                return cached;
            }
            // Image was invalid, remove from cache and reload
            this.cache.delete(name);
        }
        
        // If supabaseSkins is empty, try to reload from localStorage
        if (this.supabaseSkins.length === 0) {
            try {
                const cachedData = localStorage.getItem(this.supabaseSkinsKey);
                if (cachedData) {
                    this.supabaseSkins = JSON.parse(cachedData);
                    console.log('Reloaded supabaseSkins from localStorage:', this.supabaseSkins.length);
                }
            } catch (e) {
                console.warn('Failed to reload skins from localStorage:', e);
            }
        }
        
        const supabaseSkin = this.supabaseSkins.find(s => s.name === name);
        if (supabaseSkin) {
            const image = await this._fetchImage(supabaseSkin.url);
            const cached = { image, url: supabaseSkin.url, name: supabaseSkin.name };
            this.cache.set(name, cached);
            // Also cache by numeric ID so player rendering can reuse
            if (supabaseSkin.numericId !== undefined) {
                this.cache.set(supabaseSkin.numericId, cached);
            }
            return cached;
        }
        
        return null;
    }

    // Get skin URL by name
    static getSkinUrlByName(name) {
        const skin = this.supabaseSkins.find(s => s.name === name);
        return skin ? skin.url : null;
    }

    static async getSkin (id) {
        try {
            const category = SkinCache._getCategoryById(id);
            const skinData = SkinCache._getSkinData(category, id);

            if (!skinData) {
                console.error('Skin data not found for id:', id);
                return null;
            }

            const { path } = skinData;

            // Check if the skin is already cached
            if (SkinCache.cache.has(id)) {
                return SkinCache.cache.get(id);
            }

            const image = await SkinCache._fetchAndCacheImage(path, id);

            // Cache the image
            SkinCache.cache.set(id, { image });

            return { image };
        } catch (error) {
            console.error('Error loading skin:', error);
            return null;
        }
    }

    static async _fetchAndCacheImage (path, id) {
        try {
            const image = await SkinCache._fetchImage(path);
            return image;
        } catch {
            return null;
        }
    }

    static _fetchImage (path) {
        // Try normal load with CORS enabled; fallback to fetch+blob to better support SVG cross-origin
        return new Promise((resolve, reject) => {
            const img = new Image();
            img.crossOrigin = 'anonymous';

            const tryBlobFallback = async () => {
                try {
                    const response = await fetch(path, { mode: 'cors' });
                    if (!response.ok) throw new Error(`HTTP ${response.status}`);
                    const blob = await response.blob();
                    const objectUrl = URL.createObjectURL(blob);

                    const imgBlob = new Image();
                    imgBlob.crossOrigin = 'anonymous';
                    imgBlob.onload = () => {
                        URL.revokeObjectURL(objectUrl);
                        resolve(imgBlob);
                    };
                    imgBlob.onerror = (err) => {
                        URL.revokeObjectURL(objectUrl);
                        reject(err);
                    };
                    imgBlob.src = objectUrl;
                } catch (err) {
                    reject(err);
                }
            };

            img.onload = () => resolve(img);
            img.onerror = () => tryBlobFallback();
            img.src = path;
        });
    }

    // Check if skinData in localStorage is empty
    static isSkinDataEmpty () {
        try {
            const cachedData = localStorage.getItem(SkinCache.localStorageSkinDataKey);
            return !cachedData || Object.keys(JSON.parse(cachedData)).length === 0;
        } catch (error) {
            console.error('Error checking localStorage skin data:', error);
            return true;
        }
    }

    static clearSkinData () {
        try {
            localStorage.removeItem(SkinCache.localStorageSkinDataKey);
        } catch (error) {
            console.error('Error clearing localStorage skin data:', error);
        }
    }
}
