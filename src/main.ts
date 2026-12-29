import * as THREE from 'three';
import './styles/main.css';
import { AudioManager } from './audio/AudioManager';
import {
  BREW_TIMING,
  CUSTOMER_CONFIG,
  ECONOMY_CONFIG,
  RECIPES,
  ROOM_CONFIG,
  STAFF_CONFIG,
  STORE_CATALOG,
  TIME_CONFIG,
  xpForNextLevel,
  type DrinkId,
  type QualityPreset,
  type StaffCandidateDef,
  type StoreItemDef,
} from './config/balance';
import { TaskQueue } from './ai/TaskQueue';
import { DeliveryManager } from './core/DeliveryManager';
import { EconomySystem, type StockKey } from './core/EconomySystem';
import { Engine } from './core/Engine';
import { EventBus } from './core/EventBus';
import {
  getDefaultQualityPreset,
  getQualityProfile,
  isMobileLike,
  triggerHaptic,
} from './core/GraphicsSettings';
import { OrderSystem, type BrewQuality } from './core/OrderSystem';
import { SaveSystem, type PlacedItemSave } from './core/SaveSystem';
import {
  REGULAR_DIALOGUES,
  StoryEventSystem,
  type WorldEventType,
} from './core/StoryEventSystem';
import { TutorialSystem } from './core/TutorialSystem';
import { WarmerOvenSystem } from './core/WarmerOvenSystem';
import { ParticleSystem } from './effects/ParticleSystem';
import { InputManager } from './input/InputManager';
import {
  isAmericanoCup,
  isCeramicCup,
  isEmptyCup,
  isEspressoCup,
  isFinishedDrink,
  isGroundCup,
  isTakeawayCup,
  type HeldItemType,
  type InteractContext,
} from './interaction/Interactable';
import { InteractionSystem } from './interaction/InteractionSystem';
import { FirstPersonHands } from './player/FirstPersonHands';
import { PlayerController } from './player/PlayerController';
import { HudUI } from './ui/HudUI';
import { DialogueUI } from './ui/DialogueUI';
import { MenuManagerUI } from './ui/MenuManagerUI';
import { MobileControls } from './ui/MobileControls';
import { OvenUI } from './ui/OvenUI';
import { StaffUI } from './ui/StaffUI';
import { StoreUI, type CartEntry } from './ui/StoreUI';
import { buildCafeRoom } from './world/CafeRoom';
import { CityIntersection } from './world/CityIntersection';
import { CustomerManager } from './world/CustomerManager';
import { DriveThruSystem } from './world/DriveThruSystem';
import { OpeningCinematic } from './world/OpeningCinematic';
import { PathfindingGrid } from './world/Pathfinding';
import { buildStoreItemMesh } from './world/PlaceableFactory';
import { StaffManager } from './world/StaffManager';

const QUALITY_ORDER: QualityPreset[] = ['low', 'medium', 'high'];
const INTRO_SEEN_KEY = 'my_cafe_intro_seen_v1';

class MyCafeApp {
  private readonly canvas = document.getElementById('game-canvas') as HTMLCanvasElement;
  private readonly isMobile = isMobileLike();
  private readonly events = new EventBus();
  private readonly audio = new AudioManager();
  private readonly economy = new EconomySystem();
  private readonly orders = new OrderSystem();
  private readonly taskQueue = new TaskQueue();
  private readonly saveSystem = new SaveSystem();
  private readonly oven = new WarmerOvenSystem();
  private readonly tutorial = new TutorialSystem();
  private readonly cinematic: OpeningCinematic;
  private readonly storeUI: StoreUI;
  private readonly ovenUI: OvenUI;
  private readonly staffUI: StaffUI;
  private readonly menuMgrUI: MenuManagerUI;
  private readonly dialogueUI: DialogueUI;
  private readonly storyEvents: StoryEventSystem;
  private readonly staff: StaffManager;
  private readonly delivery: DeliveryManager;
  private readonly city: CityIntersection;
  private readonly driveThru: DriveThruSystem;
  private readonly eventBannerEl = document.getElementById('event-banner');
  private activeWorldEvent: WorldEventType = 'none';

  private readonly engine: Engine;
  private readonly cafeRoom: ReturnType<typeof buildCafeRoom>;
  private readonly pathfinder: PathfindingGrid;
  private readonly customers: CustomerManager;
  private readonly particles: ParticleSystem;
  private readonly hands: FirstPersonHands;
  private readonly interactions: InteractionSystem;
  private readonly input: InputManager;
  private readonly player: PlayerController;
  private readonly hud: HudUI;
  private readonly mobileControls: MobileControls;

  private isPlaying = false;
  private isModalOpen = false;
  private hasStartedOnce = false;
  private isTabHidden = false;
  private lastTimestamp = 0;
  private rafId = 0;

  private level: number = ECONOMY_CONFIG.startingLevel;
  private xp = 0;
  private rating: number = ECONOMY_CONFIG.startingRating;
  private gameHour: number = TIME_CONFIG.startHour;
  private holding: HeldItemType = 'none';
  private holdingQuality: BrewQuality | null = null;

  // State brewing aktif
  private isBrewing = false;
  private brewProgress = 0;
  private brewTargetTakeaway = true;
  private brewSteamTimer = 0;

  // State meja kotor/minum
  private readonly tableCupState = new Map<string, 'none' | 'drinking' | 'dirty'>([
    ['table-1', 'none'],
    ['table-2', 'none'],
  ]);

  private ticketUiTimer = 0;
  private ovenSteamTimer = 0;
  private ovenUiTimer = 0;
  private staffSyncTimer = 0;
  private slowMoTimer = 0;
  private reducedMotion = false;
  private firstHireSeen = false;
  private dirtyCupsWaitingSink = 0;

  // Store inventory & placed items
  private inventory: Record<string, number> = {};
  private placedItems: PlacedItemSave[] = [];

  // Placement mode state
  private placingItem: StoreItemDef | null = null;
  private ghostGroup: THREE.Group | null = null;
  private ghostValid = false;
  private ghostRotY = 0;
  private ghostX = 0;
  private ghostZ = 0;
  private readonly placementBarEl = document.getElementById('placement-bar')!;
  private readonly placementTitleEl = document.getElementById('placement-title')!;
  private readonly placementStatusEl = document.getElementById('placement-status')!;
  private readonly placeConfirmBtn = document.getElementById('btn-place-confirm')!;
  private readonly placeRotateBtn = document.getElementById('btn-place-rotate')!;
  private readonly placeStoreBtn = document.getElementById('btn-place-store')!;
  private readonly placeSellBtn = document.getElementById('btn-place-sell')!;
  private readonly placeCancelBtn = document.getElementById('btn-place-cancel')!;
  private editingPlacedUid: string | null = null;

  constructor() {
    const initialQuality = getDefaultQualityPreset();
    this.engine = new Engine(this.canvas, initialQuality);

    this.cafeRoom = buildCafeRoom({
      onDoorToggle: (_open, pos) => this.audio.playDoorBell(pos),
      onTakeTakeawayCup: (ctx) => this.handleTakeTakeawayCup(ctx),
      onTakeCeramicCup: (ctx) => this.handleTakeCeramicCup(ctx),
      onTakeCroissant: (ctx) => this.handleTakeCroissant(ctx),
      onGrindCoffee: (ctx, pos) => this.handleGrind(ctx, pos),
      onEspressoInteract: (ctx, pos) => this.handleEspresso(ctx, pos),
      onHotWaterInteract: (ctx, pos) => this.handleHotWater(ctx, pos),
      onRegisterInteract: (ctx, pos) => this.handleRegister(ctx, pos),
      onPickupInteract: (ctx, pos) => this.handlePickupServe(ctx, pos),
      onTableInteract: (tableId, ctx, pos) => this.handleTable(tableId, ctx, pos),
      onSinkInteract: (ctx, pos) => this.handleSink(ctx, pos),
      onTrashInteract: (ctx, pos) => this.handleTrash(ctx, pos),
      onOvenInteract: (ctx, pos) => this.handleOvenInteract(ctx, pos),
      getTableCupState: (tableId) => this.tableCupState.get(tableId) ?? 'none',
      canServeTable: (tableId, holding) => this.canServeTable(tableId, holding),
      canServePickup: (holding) => this.canServePickup(holding),
      hasWaitingOrder: () => this.customers.getWaitingOrderCustomer() !== null,
      isBrewing: () => this.isBrewing,
      getBrewProgress: () => this.brewProgress,
    });
    this.engine.scene.add(this.cafeRoom.group);

    this.city = new CityIntersection();
    this.city.onBenchSit = (pos) => {
      if (this.player.isSeated()) {
        this.player.setSeated(false);
        this.hud.showToast('Berdiri dari bangku.');
      } else {
        this.player.setSeated(true, pos);
        this.hud.showToast('Duduk santai di bangku. Tekan E / Space untuk berdiri.');
      }
    };
    this.city.onGreetCitizen = (msg) => {
      this.audio.playUiClick();
      this.xp += 3;
      this.hud.setLevel(this.level, this.xp / xpForNextLevel(this.level));
      this.hud.showToast(`${msg} (+3 XP)`);
    };
    this.city.onToggleOpenSign = () => {
      this.handleDayAction();
    };
    this.engine.scene.add(this.city.group);

    this.driveThru = new DriveThruSystem({
      onUnlockAttempt: () => {
        if (this.level < ECONOMY_CONFIG.driveThruUnlockLevel) return false;
        if (this.economy.money < ECONOMY_CONFIG.driveThruUnlockCost) {
          this.audio.playError();
          this.hud.showToast(`Butuh $${ECONOMY_CONFIG.driveThruUnlockCost} untuk membuka Drive-Thru.`);
          return false;
        }
        this.economy.money = Math.round((this.economy.money - ECONOMY_CONFIG.driveThruUnlockCost) * 100) / 100;
        this.hud.setMoney(this.economy.money);
        this.audio.playLevelUpFanfare();
        this.hud.showToast('Drive-Thru resmi dibuka!');
        this.persistSave();
        return true;
      },
      onOrderServed: (drink, price, tip) => {
        this.completePayment(price, tip, drink, 'Drive-Thru', this.cafeRoom.positions.register);
      },
      onCarTimeout: () => {
        this.economy.recordMissedOrder();
        this.rating = Math.max(1.0, Math.round((this.rating - 0.15) * 10) / 10);
        this.hud.setRating(this.rating);
        this.audio.playError();
        this.hud.showToast('Mobil Drive-Thru pergi karena menunggu terlalu lama.');
      },
      onShowToast: (msg) => this.hud.showToast(msg),
    });
    this.engine.scene.add(this.driveThru.group);

    this.delivery = new DeliveryManager({
      onDeliveryComplete: (item) => {
        this.audio.playDoorBell(this.cafeRoom.positions.door);
        const interactable = this.delivery.spawnParcel(item);
        this.interactions.register(interactable);
        this.hud.showToast(`Paket ${item.name} tiba di depan pintu masuk kafe!`);
      },
      onParcelInteract: (parcelId, item) => {
        this.interactions.unregister(parcelId);
        this.delivery.removeParcel(parcelId);
        this.inventory[item.id] = (this.inventory[item.id] ?? 0) + 1;
        this.persistSave();
        this.startPlacementMode(item);
      },
    });
    this.engine.scene.add(this.delivery.group);

    this.pathfinder = new PathfindingGrid(this.cafeRoom.colliders);
    this.customers = new CustomerManager(this.pathfinder, this.orders, {
      onCustomerEntered: () => {
        this.cafeRoom.pulseDoorOpenForNpc();
        this.audio.playDoorBell(this.cafeRoom.positions.door);
      },
      onOrderReadyToTake: () => {},
      onCustomerWalkout: (order) => {
        this.economy.recordMissedOrder();
        this.rating = Math.max(1.0, Math.round((this.rating - CUSTOMER_CONFIG.ratingLossWalkout) * 10) / 10);
        this.hud.setRating(this.rating);
        this.audio.playError();
        this.hud.resolveOrderTicket(order.id, 'cancel');
        this.hud.showToast(`${order.customerName} pergi karena menunggu terlalu lama! Rating turun.`);
      },
      onCustomerFinishedDineIn: (tableId, order) => {
        this.tableCupState.set(tableId, 'dirty');
        this.cafeRoom.setTableVisualCup(tableId, 'dirty');
        this.completePayment(order.price, order.tip, order.drink, order.customerName, undefined, order.id);
      },
      onShowToast: (msg) => this.hud.showToast(msg),
    });
    this.engine.scene.add(this.customers.group);

    this.particles = new ParticleSystem(110);
    this.engine.scene.add(this.particles.mesh);

    this.hands = new FirstPersonHands();
    this.engine.camera.add(this.hands.group);
    this.engine.scene.add(this.engine.camera);

    this.interactions = new InteractionSystem();
    for (const item of this.cafeRoom.interactables) {
      this.interactions.register(item);
    }
    for (const item of this.city.interactables) {
      this.interactions.register(item);
    }
    for (const item of this.driveThru.interactables) {
      this.interactions.register(item);
    }

    this.player = new PlayerController(this.engine.camera);
    this.player.onFootstep = (sprinting) => this.audio.playFootstep(sprinting);
    this.input = new InputManager({
      onMouseLook: (dx, dy) => this.player.applyMouseLook(dx, dy),
      onInteract: () => this.performInteract(),
      onJump: () => this.player.jump(),
      onPause: () => this.pauseToMenu(),
    });

    this.hud = new HudUI(
      {
        onPlay: () => this.startOrResume(),
        onReplayStory: () => this.playStoryCinematic(),
        onReplayTutorial: () => this.replayTutorial(),
        onPauseClick: () => this.pauseToMenu(),
        onCycleQuality: () => this.cycleQuality(),
        onSelectQuality: (preset) => this.setQuality(preset),
        onToggleHeadBob: () => this.toggleHeadBob(),
        onToggleShake: () => this.toggleShake(),
        onToggleReducedMotion: () => this.toggleReducedMotion(),
        onAudioSliderChange: (bus, val) => {
          this.audio.unlock();
          this.audio.setBusVolume(bus, val);
          this.persistSave();
        },
        onToggleAudio: () => this.toggleAudio(),
        onCloseLevelUp: () => {
          this.audio.playUiClick();
          this.isModalOpen = false;
          if (this.isPlaying) {
            this.player.setActive(true);
            this.input.setActive(true);
            this.mobileControls.setVisible(this.isMobile);
            if (!this.isMobile) this.requestDesktopPointerLock();
          }
        },
        onInteractClick: () => this.performInteract(),
        onOpenMenuMgr: () => this.openMenuMgrModal(),
        onOpenStaff: () => this.openStaffModal(),
        onOpenStore: () => this.openStoreModal(),
        onOpenPos: () => this.openPosModal(),
        onClosePos: () => this.closePosModal(),
        onBuyStock: (key) => this.buyStock(key),
        onTakeLoan: () => this.takeLoan(),
        onDayAction: () => this.handleDayAction(),
        onNextDay: () => this.startNextDay(),
      },
      this.isMobile
    );
    this.hud.setQuality(initialQuality);
    this.hud.setHeadBob(this.player.headBobEnabled);
    this.hud.setShakeEnabled(this.player.microShakeEnabled);
    this.hud.setReducedMotion(this.reducedMotion);
    this.hud.syncAudioSliders(this.audio.getSettings());
    this.hud.setMoney(this.economy.money, true);
    this.hud.setDayPhase(this.economy.day, this.economy.phase);
    this.hud.setLevel(this.level, this.xp / xpForNextLevel(this.level));
    this.hud.setClock(this.gameHour);
    this.hud.setRating(this.rating);
    this.hud.setHolding(this.holding);
    this.hud.setMenuVisible(true, false);

    this.mobileControls = new MobileControls({
      onMove: (x, z) => this.input.setTouchMove(x, z),
      onLook: (x, y) => this.input.setTouchLook(x, y),
      onSprint: (active) => this.input.setTouchSprint(active),
      onJump: () => this.player.jump(),
      onInteract: () => this.performInteract(),
    });
    this.mobileControls.setVisible(false);

    this.cinematic = new OpeningCinematic(this.canvas, this.audio, () => {
      try {
        localStorage.setItem(INTRO_SEEN_KEY, '1');
      } catch {
        // Abaikan jika storage diblokir
      }
      this.enterGameplay();
      if (!this.tutorial.hasCompletedBefore()) {
        this.tutorial.start();
      }
    });

    this.storeUI = new StoreUI({
      onClose: () => this.closeStoreModal(),
      onCheckoutCart: (entries) => this.handleCheckoutCart(entries),
      onStartPlace: (item) => this.startPlacementMode(item),
      onUiSound: () => this.audio.playUiClick(),
    });

    this.menuMgrUI = new MenuManagerUI({
      onClose: () => this.closeMenuMgrModal(),
      onSaveMenu: (menu) => {
        this.menuMgrUI.setMenu(menu);
        this.hud.showToast('Nama & harga menu diperbarui.');
        this.persistSave();
      },
      onUiSound: () => this.audio.playUiClick(),
    });

    this.ovenUI = new OvenUI({
      onClose: () => this.closeOvenModal(),
      onTakeSlot: (idx) => this.handleTakeFromOven(idx),
      onDiscardSlot: (idx) => this.handleDiscardFromOven(idx),
    });

    this.staff = new StaffManager(
      this.pathfinder,
      this.taskQueue,
      {
        register: { x: 1.02, z: -2.45 },
        espresso: { x: -1.55, z: -2.45 },
        sink: { x: -2.15, z: -3.05 },
        restSpot: { x: 2.3, z: -2.75 },
        pickup: { x: -0.08, z: -2.45 },
        getTablePos: (tableId) => {
          if (tableId === 'table-1') return { x: -2.75, z: 0.65 };
          if (tableId === 'table-2') return { x: 2.75, z: 0.65 };
          const placed = this.placedItems.find((p) => p.uid === tableId);
          return placed ? { x: placed.x, z: placed.z - 0.8 } : { x: 0, z: 0 };
        },
      },
      {
        onCompleteTakeOrder: () => this.staffTakeOrder(),
        onCompleteBrewDrink: (orderId) => this.staffBrewAndServe(orderId),
        onCompleteServeDineIn: (orderId) => this.staffServeDineIn(orderId),
        onCompleteCleanTable: (tableId) => this.staffCleanTable(tableId),
        onCompleteWashCup: () => this.staffWashCup(),
        onStaffXpGain: (amt, msg) => {
          this.xp += amt;
          this.hud.setLevel(this.level, this.xp / xpForNextLevel(this.level));
          this.hud.showToast(msg);
          this.persistSave();
        },
        onShowToast: (msg) => this.hud.showToast(msg),
      }
    );
    this.engine.scene.add(this.staff.group);

    this.staffUI = new StaffUI({
      onClose: () => this.closeStaffModal(),
      onHire: (cand) => this.handleHireStaff(cand),
      onUpgrade: (id) => this.handleUpgradeStaff(id),
      onFire: (id) => this.handleFireStaff(id),
      onInteract: (id, act) => {
        if (id === '__refresh__') {
          this.refreshStaffModal();
          return;
        }
        if (this.staff.interactWithStaff(id, act)) {
          this.audio.playUiClick();
          this.refreshStaffModal();
        }
      },
      onUiSound: () => this.audio.playUiClick(),
    });

    this.dialogueUI = new DialogueUI({
      onChoose: (node, choice) => {
        this.rating = Math.max(1.0, Math.min(5.0, Math.round((this.rating + choice.ratingDelta) * 100) / 100));
        this.hud.setRating(this.rating);
        if (choice.tipBonus > 0) {
          this.economy.money = Math.round((this.economy.money + choice.tipBonus) * 100) / 100;
          this.hud.setMoney(this.economy.money);
        }
        this.storyEvents.addRelation(node.speaker, choice.relationDelta);
        this.persistSave();
      },
      onClose: () => {
        this.isModalOpen = false;
        if (this.isPlaying) {
          this.player.setActive(true);
          this.input.setActive(true);
          this.mobileControls.setVisible(this.isMobile);
          if (!this.isMobile) this.requestDesktopPointerLock();
        }
      },
      onUiSound: () => this.audio.playUiClick(),
    });

    this.storyEvents = new StoryEventSystem({
      onWarning: (label, sec) => {
        if (this.eventBannerEl) {
          this.eventBannerEl.textContent = `Peringatan (${sec}s): ${label}`;
          this.eventBannerEl.classList.remove('hidden');
        }
      },
      onEventStart: (type, label) => {
        this.activeWorldEvent = type;
        if (this.eventBannerEl) {
          this.eventBannerEl.textContent = `Event Aktif: ${label}`;
          this.eventBannerEl.classList.remove('hidden');
        }
        if (type === 'hujan') this.city.setRaining(true);
        if (type === 'mati_listrik') this.cafeRoom.setBlackout(true);
        if (type === 'food_critic') {
          this.openDialogueNode(REGULAR_DIALOGUES[2]);
        }
        this.hud.showToast(`Event dimulai: ${label}!`);
      },
      onEventEnd: (type) => {
        this.activeWorldEvent = 'none';
        if (type === 'hujan') this.city.setRaining(false);
        if (type === 'mati_listrik') this.cafeRoom.setBlackout(false);
        this.eventBannerEl?.classList.add('hidden');
        this.hud.showToast('Suasana kota kembali normal.');
      },
    });

    // Tombol Game Baru & Reset Data di menu utama
    document.getElementById('btn-new-game')?.addEventListener('click', () => {
      if (window.confirm('Mulai Game Baru? Progres sebelumnya akan diganti.')) {
        void this.saveSystem.clear();
        try {
          localStorage.removeItem(INTRO_SEEN_KEY);
          localStorage.removeItem('my_cafe_tutorial_done_v1');
        } catch {
          // Abaikan
        }
        window.location.reload();
      }
    });
    document.getElementById('btn-reset-data')?.addEventListener('click', () => {
      if (window.confirm('Reset seluruh data tersimpan di browser?')) {
        void this.saveSystem.clear();
        try {
          localStorage.clear();
        } catch {
          // Abaikan
        }
        window.location.reload();
      }
    });

    this.placeRotateBtn.addEventListener('click', () => this.rotatePlacement());
    this.placeStoreBtn.addEventListener('click', () => this.storeEditingItemToInventory());
    this.placeSellBtn.addEventListener('click', () => this.sellEditingItem());
    this.placeCancelBtn.addEventListener('click', () => this.cancelPlacementMode());
    this.placeConfirmBtn.addEventListener('click', () => this.confirmPlacement());

    this.bindGlobalEvents();
    void this.loadSavedState();
    this.startLoop();
  }

  private async loadSavedState(): Promise<void> {
    await this.saveSystem.init();
    const saved = await this.saveSystem.load();
    if (!saved) return;

    this.economy.money = saved.money;
    this.economy.loanDebt = saved.loanDebt;
    this.economy.day = saved.day;
    this.economy.stock = { ...this.economy.stock, ...saved.stock };
    this.level = saved.level;
    this.xp = saved.xp;
    this.rating = saved.rating;
    this.inventory = { ...saved.inventory };
    this.placedItems = [...saved.placedItems];
    this.reducedMotion = saved.reducedMotion;
    this.firstHireSeen = saved.firstHireSeen;
    this.audio.applySettings(saved.audio);
    this.hud.setReducedMotion(this.reducedMotion);
    this.hud.syncAudioSliders(this.audio.getSettings());
    if (saved.staff.length > 0) {
      this.staff.loadFromSave(saved.staff);
    }
    if (saved.customMenu) {
      this.menuMgrUI.setMenu(saved.customMenu);
    }
    this.driveThru.setUnlocked(saved.driveThruUnlocked);

    for (const p of this.placedItems) {
      const def = STORE_CATALOG.find((i) => i.id === p.itemId);
      if (def) {
        this.spawnPlacedItemInWorld(p, def);
      }
    }
    this.pathfinder.rebuild(this.cafeRoom.colliders);

    this.hud.setMoney(this.economy.money, true);
    this.hud.setLevel(this.level, this.xp / xpForNextLevel(this.level));
    this.hud.setRating(this.rating);
    this.hud.setDayPhase(this.economy.day, this.economy.phase);
    // Save lama tidak dipaksa menonton opening cinematic
    try {
      localStorage.setItem(INTRO_SEEN_KEY, '1');
    } catch {
      // Abaikan
    }
    this.hud.showToast('Data cafe sebelumnya berhasil dimuat.');
  }

  private persistSave(): void {
    void this.saveSystem.save({
      schemaVersion: 6,
      savedAt: Date.now(),
      money: this.economy.money,
      loanDebt: this.economy.loanDebt,
      level: this.level,
      xp: this.xp,
      rating: this.rating,
      day: this.economy.day,
      stock: { ...this.economy.stock },
      inventory: { ...this.inventory },
      placedItems: [...this.placedItems],
      audio: this.audio.getSettings(),
      reducedMotion: this.reducedMotion,
      staff: this.staff.getRecords(),
      firstHireSeen: this.firstHireSeen,
      customMenu: this.menuMgrUI.getMenu(),
      driveThruUnlocked: this.driveThru.isUnlocked(),
    });
  }

  private bindGlobalEvents(): void {
    window.addEventListener('resize', () => this.engine.resize());
    window.addEventListener('keydown', (e) => {
      // Input guardrail: abaikan pintasan saat fokus di field teks / IME composition
      const target = e.target as HTMLElement | null;
      if (
        e.isComposing ||
        target?.tagName === 'INPUT' ||
        target?.tagName === 'TEXTAREA' ||
        target?.isContentEditable
      ) {
        return;
      }
      if (this.cinematic.isActive()) return;
      if (this.storeUI.isVisible() && this.storeUI.isConfirmOpen()) return;

      if (e.code === 'KeyQ' && !e.repeat && this.isPlaying) {
        e.preventDefault();
        if (this.storeUI.isVisible()) {
          this.closeStoreModal();
        } else if (!this.isModalOpen && !this.placingItem) {
          this.openStoreModal();
        }
        return;
      }

      if (e.code === 'KeyK' && !e.repeat && this.isPlaying) {
        e.preventDefault();
        if (this.menuMgrUI.isVisible()) {
      this.closeMenuMgrModal();
      return;
    }
    if (this.staffUI.isVisible()) {
          this.closeStaffModal();
        } else if (!this.isModalOpen && !this.placingItem) {
          this.openStaffModal();
        }
        return;
      }

      if (e.code === 'Tab' && this.storeUI.isVisible()) {
        e.preventDefault();
        if (e.shiftKey) this.storeUI.prevCategory();
        else this.storeUI.nextCategory();
        return;
      }

      if (e.code === 'KeyR' && this.placingItem && !e.repeat) {
        this.rotatePlacement();
      }
    });

    document.addEventListener('visibilitychange', () => {
      this.isTabHidden = document.hidden;
      this.audio.setTabSuspended(this.isTabHidden);
      if (this.isTabHidden && this.isPlaying) {
        this.player.setActive(false);
        this.input.setActive(false);
      } else if (!this.isTabHidden && this.isPlaying && !this.isModalOpen) {
        this.lastTimestamp = performance.now();
        this.player.setActive(true);
        this.input.setActive(true);
      }
    });

    document.addEventListener('pointerlockchange', () => {
      const locked = document.pointerLockElement === this.canvas;
      this.input.setPointerLocked(locked);
      if (!this.isMobile && !locked && this.isPlaying && !this.isModalOpen) {
        this.pauseToMenu();
      }
    });

    this.canvas.addEventListener('click', () => {
      if (this.isPlaying && !this.isModalOpen && this.placingItem && this.ghostValid) {
        // 1-klik langsung memasang barang saat Placement Mode!
        this.confirmPlacement();
        return;
      }
      if (this.isPlaying && !this.isModalOpen && !this.isMobile && document.pointerLockElement !== this.canvas) {
        this.requestDesktopPointerLock();
      }
    });
  }

  private requestDesktopPointerLock(): void {
    if (this.isMobile) return;
    if (typeof this.canvas.requestPointerLock === 'function') {
      try {
        this.canvas.requestPointerLock();
      } catch {
        // Abaikan jika browser menolak pointer lock
      }
    }
  }

  private hasSeenIntro(): boolean {
    try {
      return localStorage.getItem(INTRO_SEEN_KEY) === '1';
    } catch {
      return false;
    }
  }

  private playStoryCinematic(): void {
    this.audio.unlock();
    this.isPlaying = false;
    this.isModalOpen = false;
    this.player.setActive(false);
    this.input.setActive(false);
    this.hud.setMenuVisible(false, true);
    this.hud.setPosModalVisible(false);
    this.mobileControls.setVisible(false);
    this.cinematic.start();
  }

  private replayTutorial(): void {
    this.audio.unlock();
    this.enterGameplay();
    this.tutorial.start();
  }

  private startOrResume(): void {
    this.audio.unlock();
    if (!this.hasStartedOnce && !this.hasSeenIntro()) {
      this.hasStartedOnce = true;
      this.playStoryCinematic();
      return;
    }
    this.enterGameplay();
    if (!this.tutorial.hasCompletedBefore() && !this.tutorial.isActive()) {
      this.tutorial.start();
    }
  }

  private enterGameplay(): void {
    this.isPlaying = true;
    this.isModalOpen = false;
    this.hasStartedOnce = true;
    this.lastTimestamp = performance.now();
    this.hud.setMenuVisible(false, true);
    this.hud.setPosModalVisible(false);
    this.audio.setMusicMood('cozy');
    this.player.setActive(true);
    this.input.setActive(true);
    this.mobileControls.setVisible(this.isMobile);

    if (!this.isMobile) {
      this.requestDesktopPointerLock();
    }
  }

  private pauseToMenu(): void {
    if (this.placingItem) {
      this.cancelPlacementMode();
      return;
    }
    if (this.menuMgrUI.isVisible()) {
      this.closeMenuMgrModal();
      return;
    }
    if (this.staffUI.isVisible()) {
      this.closeStaffModal();
      return;
    }
    if (this.storeUI.isVisible()) {
      this.closeStoreModal();
      return;
    }
    if (this.ovenUI.isVisible()) {
      this.closeOvenModal();
      return;
    }
    if (this.isModalOpen) {
      this.closePosModal();
      return;
    }
    this.isPlaying = false;
    this.player.setActive(false);
    this.input.setActive(false);
    this.mobileControls.setVisible(false);
    this.interactions.clear();
    this.hud.setInteractionTarget(null);
    this.mobileControls.setInteractionTarget(null);
    this.hud.setMenuVisible(true, this.hasStartedOnce);

    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
  }

  // ==================== KARYAWAN & AI ====================
  private openDialogueNode(node: (typeof REGULAR_DIALOGUES)[number]): void {
    this.isModalOpen = true;
    this.player.setActive(false);
    this.input.setActive(false);
    this.mobileControls.setVisible(false);
    if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
    this.dialogueUI.openDialogue(node);
  }

  private openMenuMgrModal(): void {
    this.audio.unlock();
    this.isModalOpen = true;
    this.player.setActive(false);
    this.input.setActive(false);
    this.mobileControls.setVisible(false);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
    this.menuMgrUI.open();
  }

  private closeMenuMgrModal(): void {
    this.menuMgrUI.close();
    this.isModalOpen = false;
    if (this.isPlaying) {
      this.player.setActive(true);
      this.input.setActive(true);
      this.mobileControls.setVisible(this.isMobile);
      if (!this.isMobile) this.requestDesktopPointerLock();
    }
  }

  private openStaffModal(): void {
    this.audio.unlock();
    this.isModalOpen = true;
    this.player.setActive(false);
    this.input.setActive(false);
    this.mobileControls.setVisible(false);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
    this.staffUI.open();
    this.refreshStaffModal();
  }

  private closeStaffModal(): void {
    this.staffUI.close();
    this.isModalOpen = false;
    if (this.isPlaying) {
      this.player.setActive(true);
      this.input.setActive(true);
      this.mobileControls.setVisible(this.isMobile);
      if (!this.isMobile) this.requestDesktopPointerLock();
    }
  }

  private refreshStaffModal(): void {
    const hiredIds = new Set(this.staff.getRecords().map((r) => r.candidateId));
    this.staffUI.render({
      money: this.economy.money,
      playerLevel: this.level,
      actors: this.staff.getActorSnapshots(),
      hiredCandidateIds: hiredIds,
    });
  }

  private handleHireStaff(cand: StaffCandidateDef): void {
    const roleCfg = STAFF_CONFIG[cand.role];
    if (this.level < roleCfg.unlockLevel) {
      this.audio.playError();
      this.hud.showToast(`Peran ${roleCfg.label} terbuka di Level ${roleCfg.unlockLevel}.`);
      return;
    }
    if (this.economy.money < roleCfg.hireCost) {
      this.audio.playError();
      this.hud.showToast(`Uang tidak cukup (butuh $${roleCfg.hireCost}).`);
      return;
    }
    this.economy.money = Math.round((this.economy.money - roleCfg.hireCost) * 100) / 100;
    this.hud.setMoney(this.economy.money);
    this.audio.playCashRegister(this.cafeRoom.positions.register);
    this.staff.hireCandidate(cand);
    if (!this.firstHireSeen) {
      this.firstHireSeen = true;
      this.staffUI.showFirstHireWelcome(cand.name, roleCfg.label);
    } else {
      this.hud.showToast(`${cand.name} (${roleCfg.label}) mulai bekerja!`);
    }
    this.refreshStaffModal();
    this.persistSave();
  }

  private handleUpgradeStaff(staffId: string): void {
    const snap = this.staff.getActorSnapshots().find((a) => a.record.id === staffId);
    if (!snap) return;
    const estCost = 120 + (snap.record.level - 1) * 80;
    if (this.economy.money < estCost) {
      this.audio.playError();
      this.hud.showToast(`Uang tidak cukup (butuh $${estCost}).`);
      return;
    }
    const res = this.staff.upgradeStaff(staffId);
    if (!res.ok) return;
    this.economy.money = Math.round((this.economy.money - res.cost) * 100) / 100;
    this.hud.setMoney(this.economy.money);
    this.audio.playCashRegister();
    this.hud.showToast(`Pelatihan selesai! Karyawan naik ke Lv ${res.newLevel}.`);
    this.refreshStaffModal();
    this.persistSave();
  }

  private handleFireStaff(staffId: string): void {
    if (this.staff.fireStaff(staffId)) {
      this.audio.playUiClick();
      this.hud.showToast('Karyawan telah diberhentikan.');
      this.refreshStaffModal();
      this.persistSave();
    }
  }

  private syncStaffTasks(): void {
    // 1. Kasir: pesanan menunggu dicatat
    const waiting = this.customers.getWaitingOrderCustomer();
    if (waiting) {
      this.taskQueue.upsertTask({
        id: `take:${waiting.order.id}`,
        type: 'take_order',
        roleHint: 'kasir',
        priority: 100,
        targetId: waiting.order.id,
        stationKey: 'register',
      });
    }

    // 2. Barista: pesanan sudah dicatat namun belum diseduh
    for (const o of this.orders.getActiveOrders()) {
      if (o.status === 'dipesan' && !o.drinkServed) {
        this.taskQueue.upsertTask({
          id: `brew:${o.id}`,
          type: 'brew_drink',
          roleHint: 'barista',
          priority: 85,
          targetId: o.id,
          stationKey: 'espresso',
        });
      }
      if (o.type === 'dine_in' && o.status === 'siap' && !o.drinkServed && o.tableId) {
        this.taskQueue.upsertTask({
          id: `serve:${o.id}`,
          type: 'serve_dine_in',
          roleHint: 'waiter',
          priority: 92,
          targetId: o.id,
          stationKey: `table:${o.tableId}`,
        });
      }
    }

    // 3. Cleaner: meja kotor & gelas kotor di wastafel
    for (const [tableId, st] of this.tableCupState.entries()) {
      if (st === 'dirty') {
        this.taskQueue.upsertTask({
          id: `clean:${tableId}`,
          type: 'clean_table',
          roleHint: 'cleaner',
          priority: 70,
          targetId: tableId,
          stationKey: `table:${tableId}`,
        });
      }
    }
    if (this.dirtyCupsWaitingSink > 0) {
      this.taskQueue.upsertTask({
        id: 'wash:sink',
        type: 'wash_cup',
        roleHint: 'cleaner',
        priority: 65,
        targetId: 'sink',
        stationKey: 'sink',
      });
    }
  }

  private staffTakeOrder(): boolean {
    const waiting = this.customers.getWaitingOrderCustomer();
    if (!waiting) return false;
    this.customers.confirmOrderTaken(waiting.customerId);
    this.audio.playCashRegister(this.cafeRoom.positions.register);
    this.hud.showToast(`Kasir mencatat pesanan ${waiting.order.customerName}.`);
    return true;
  }

  private staffBrewAndServe(orderId: string): boolean {
    const order = this.orders.getOrder(orderId);
    if (!order || order.drinkServed || order.status === 'selesai' || order.status === 'batal') return false;

    // Barista cek oven penghangat lebih dulu untuk minuman yang cocok!
    let quality: BrewQuality = 'perfect';
    let fromOven = false;
    const matchSlotIdx = this.oven.slots.findIndex(
      (s) =>
        s.occupied &&
        !s.expired &&
        s.drink === order.drink &&
        s.takeaway === (order.type === 'takeaway')
    );
    if (matchSlotIdx !== -1) {
      const taken = this.oven.takeSlot(matchSlotIdx);
      if (taken && taken.quality) quality = taken.quality;
      fromOven = true;
    } else {
      if (this.economy.stock.beans <= 0) return false;
      this.economy.stock.beans -= 1;
      if (order.drink === 'americano' && this.economy.stock.water > 0) {
        this.economy.stock.water -= 1;
      }
      if (order.type === 'takeaway' && this.economy.stock.cupTakeaway > 0) {
        this.economy.stock.cupTakeaway -= 1;
      }
    }

    order.brewQuality = quality;
    this.audio.playEspressoSteam(this.cafeRoom.positions.espresso, 0.7);
    if (order.type === 'takeaway') {
      order.drinkServed = true;
      order.snackServed = true;
      const tip = Math.round((BREW_TIMING.tipBonus[quality] + 1.0) * 10) / 10;
      this.customers.serveTakeaway(order.customerId);
      this.completePayment(order.price, tip, order.drink, order.customerName, this.cafeRoom.positions.register, order.id);
      if (fromOven) this.hud.showToast(`Barista mengambil ${order.drink} hangat dari Oven!`);
    } else {
      this.orders.transition(order.id, 'siap');
    }
    return true;
  }

  private staffServeDineIn(orderId: string): boolean {
    const order = this.orders.getOrder(orderId);
    if (!order || order.drinkServed || !order.tableId) return false;
    order.drinkServed = true;
    order.snackServed = true;
    order.tip = Math.round((BREW_TIMING.tipBonus[order.brewQuality ?? 'perfect'] + 1.0) * 10) / 10;
    this.tableCupState.set(order.tableId, 'drinking');
    this.cafeRoom.setTableVisualCup(order.tableId, 'coffee');
    this.customers.serveDineIn(order.tableId, order.id);
    return true;
  }

  private staffCleanTable(tableId: string): boolean {
    if (this.tableCupState.get(tableId) !== 'dirty') return false;
    this.tableCupState.set(tableId, 'none');
    this.cafeRoom.setTableVisualCup(tableId, 'none');
    this.dirtyCupsWaitingSink += 1;
    this.audio.playCupClink();
    return true;
  }

  private staffWashCup(): boolean {
    if (this.dirtyCupsWaitingSink <= 0) return false;
    this.dirtyCupsWaitingSink -= 1;
    this.economy.stock.cupCeramic += 1;
    this.audio.playEspressoSteam(this.cafeRoom.positions.sink, 0.5);
    return true;
  }

  private openStoreModal(): void {
    this.audio.unlock();
    this.isModalOpen = true;
    this.player.setActive(false);
    this.input.setActive(false);
    this.mobileControls.setVisible(false);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
    this.storeUI.open(this.economy.money, this.level, this.inventory);
  }

  private closeStoreModal(): void {
    this.storeUI.close();
    this.isModalOpen = false;
    if (this.isPlaying) {
      this.player.setActive(true);
      this.input.setActive(true);
      this.mobileControls.setVisible(this.isMobile);
      if (!this.isMobile) this.requestDesktopPointerLock();
    }
  }

  private handleCheckoutCart(entries: CartEntry[]): void {
    const total = entries.reduce((sum, e) => sum + e.item.price * e.qty, 0);
    if (this.economy.money < total) {
      this.audio.playError();
      this.hud.showToast('Uang tidak cukup untuk checkout keranjang.');
      return;
    }

    this.economy.money = Math.round((this.economy.money - total) * 100) / 100;
    this.hud.setMoney(this.economy.money);
    this.audio.playCashRegister(this.cafeRoom.positions.register);
    if (this.isMobile) triggerHaptic(24);

    for (const { item, qty } of entries) {
      if (item.category === 'bahan' && item.stockKey && item.stockAmount) {
        this.economy.stock[item.stockKey] += item.stockAmount * qty;
        this.economy.dailyStockCost += item.price * qty;
      } else {
        for (let k = 0; k < qty; k++) {
          this.delivery.enqueue(item);
        }
      }
    }

    const hasParcel = entries.some((e) => e.item.placeable);
    this.hud.showToast(
      hasParcel
        ? `Pembelian selesai (-$${total})! Kurir mengantar dalam 20 detik.`
        : `Pembelian selesai (-$${total})! Stok langsung bertambah.`
    );
    this.storeUI.refreshState(this.economy.money, this.level, this.inventory);
    this.persistSave();
  }

  private storeEditingItemToInventory(): void {
    if (!this.editingPlacedUid || !this.placingItem) return;
    this.interactions.unregister(this.editingPlacedUid);
    this.cafeRoom.removePlacedDecor(this.editingPlacedUid);
    this.placedItems = this.placedItems.filter((p) => p.uid !== this.editingPlacedUid);
    this.inventory[this.placingItem.id] = (this.inventory[this.placingItem.id] ?? 0) + 1;
    this.pathfinder.rebuild(this.cafeRoom.colliders);
    this.persistSave();
    this.hud.showToast(`${this.placingItem.name} disimpan kembali ke inventaris.`);
    this.cancelPlacementMode();
  }

  private sellEditingItem(): void {
    if (!this.editingPlacedUid || !this.placingItem) return;
    const refund = Math.round(this.placingItem.price * 0.5);
    this.interactions.unregister(this.editingPlacedUid);
    this.cafeRoom.removePlacedDecor(this.editingPlacedUid);
    this.placedItems = this.placedItems.filter((p) => p.uid !== this.editingPlacedUid);
    this.economy.money += refund;
    this.hud.setMoney(this.economy.money);
    this.audio.playCashRegister();
    this.pathfinder.rebuild(this.cafeRoom.colliders);
    this.persistSave();
    this.hud.showToast(`${this.placingItem.name} terjual kembali (+$${refund}).`);
    this.cancelPlacementMode();
  }

  private editPlacedFurniture(record: PlacedItemSave, def: StoreItemDef): void {
    this.interactions.unregister(record.uid);
    this.cafeRoom.removePlacedDecor(record.uid);
    this.placedItems = this.placedItems.filter((p) => p.uid !== record.uid);
    this.pathfinder.rebuild(this.cafeRoom.colliders);
    this.inventory[def.id] = (this.inventory[def.id] ?? 0) + 1;

    this.startPlacementMode(def);
    this.editingPlacedUid = record.uid;
    this.ghostRotY = record.rotY;
    this.placeStoreBtn.classList.remove('hidden');
    this.placeSellBtn.classList.remove('hidden');
    this.hud.showToast(`Memindahkan ${def.name}. Klik / Pasang untuk taruh, atau Jual 50%.`);
  }

  private startPlacementMode(item: StoreItemDef): void {
    if (!item.placeable || (this.inventory[item.id] ?? 0) <= 0) return;
    this.storeUI.close();
    this.isModalOpen = false;
    this.placingItem = item;
    this.ghostRotY = 0;

    const ghost = buildStoreItemMesh(item.id);
    ghost.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        child.castShadow = false;
        child.receiveShadow = false;
        child.material = new THREE.MeshBasicMaterial({
          color: 0x7a8b6f,
          transparent: true,
          opacity: 0.55,
          depthWrite: false,
        });
      }
    });
    this.ghostGroup = ghost;
    this.engine.scene.add(ghost);

    this.placementTitleEl.textContent = `Pasang: ${item.name}`;
    this.placementBarEl.classList.remove('hidden');

    if (this.isPlaying) {
      this.player.setActive(true);
      this.input.setActive(true);
      this.mobileControls.setVisible(this.isMobile);
    }
    this.hud.showToast('Arahkan pandangan untuk menempatkan. R = Putar 90°.');
  }

  private rotatePlacement(): void {
    if (!this.placingItem) return;
    this.ghostRotY = (this.ghostRotY + Math.PI / 2) % (Math.PI * 2);
    if (this.isMobile) triggerHaptic(12);
  }

  private cancelPlacementMode(): void {
    if (this.ghostGroup) {
      this.engine.scene.remove(this.ghostGroup);
      this.ghostGroup = null;
    }
    this.placingItem = null;
    this.editingPlacedUid = null;
    this.placeStoreBtn.classList.add('hidden');
    this.placeSellBtn.classList.add('hidden');
    this.placementBarEl.classList.add('hidden');
  }

  private updatePlacementGhost(): void {
    if (!this.placingItem || !this.ghostGroup) return;

    const dir = new THREE.Vector3();
    this.engine.camera.getWorldDirection(dir);
    dir.y = 0;
    if (dir.lengthSq() < 0.001) dir.set(0, 0, -1);
    dir.normalize();

    const targetX = this.player.position.x + dir.x * 2.2;
    const targetZ = this.player.position.z + dir.z * 2.2;
    const snap = 0.5;
    this.ghostX = Math.round(targetX / snap) * snap;
    this.ghostZ = Math.round(targetZ / snap) * snap;

    this.ghostGroup.position.set(this.ghostX, 0, this.ghostZ);
    this.ghostGroup.rotation.y = this.ghostRotY;

    const rot90 = Math.abs(Math.sin(this.ghostRotY)) > 0.5;
    const sizeX = this.placingItem.sizeX ?? 0.8;
    const sizeZ = this.placingItem.sizeZ ?? 0.8;
    const hw = (rot90 ? sizeZ : sizeX) / 2;
    const hd = (rot90 ? sizeX : sizeZ) / 2;

    const minX = this.ghostX - hw;
    const maxX = this.ghostX + hw;
    const minZ = this.ghostZ - hd;
    const maxZ = this.ghostZ + hd;

    let valid = true;
    // Batas ruangan
    if (
      minX < -ROOM_CONFIG.width / 2 + 0.15 ||
      maxX > ROOM_CONFIG.width / 2 - 0.15 ||
      minZ < -ROOM_CONFIG.depth / 2 + 0.15 ||
      maxZ > ROOM_CONFIG.depth / 2 - 0.25
    ) {
      valid = false;
    }
    // Jaga jalur pintu utama tetap bebas
    if (valid && maxZ > ROOM_CONFIG.depth / 2 - 1.4 && minX < 1.0 && maxX > -1.0) {
      valid = false;
    }
    // Tidak tumpang tindih dengan furnitur/counter
    if (valid) {
      for (const c of this.cafeRoom.colliders) {
        if (minX < c.maxX + 0.1 && maxX > c.minX - 0.1 && minZ < c.maxZ + 0.1 && maxZ > c.minZ - 0.1) {
          valid = false;
          break;
        }
      }
    }

    this.ghostValid = valid;
    this.placementStatusEl.textContent = valid
      ? 'Posisi Valid (Grid 0.5m)'
      : 'Terhalang / Menutup Jalur';
    this.placementStatusEl.className = `placement-status ${valid ? 'valid' : 'invalid'}`;
    this.placeConfirmBtn.toggleAttribute('disabled', !valid);

    const color = valid ? 0x7a8b6f : 0xc4663f;
    this.ghostGroup.traverse((child) => {
      if (child instanceof THREE.Mesh && child.material instanceof THREE.MeshBasicMaterial) {
        child.material.color.setHex(color);
      }
    });
  }

  private confirmPlacement(): void {
    if (!this.placingItem || !this.ghostValid) return;
    const item = this.placingItem;
    const uid = `placed-${Date.now()}-${Math.floor(Math.random() * 1000)}`;
    const record: PlacedItemSave = {
      uid,
      itemId: item.id,
      x: this.ghostX,
      z: this.ghostZ,
      rotY: this.ghostRotY,
    };

    this.placedItems.push(record);
    this.inventory[item.id] = Math.max(0, (this.inventory[item.id] ?? 1) - 1);
    this.spawnPlacedItemInWorld(record, item, !this.reducedMotion);
    this.pathfinder.rebuild(this.cafeRoom.colliders);
    this.persistSave();

    this.particles.emitBurst(new THREE.Vector3(record.x, 0.3, record.z), 12, { scale: 0.9 });
    this.audio.playCupClink(new THREE.Vector3(record.x, 0.4, record.z));
    if (this.isMobile) triggerHaptic(24);
    this.hud.showToast(`${item.name} berhasil dipasang!`);
    this.cancelPlacementMode();
  }

  private spawnPlacedItemInWorld(record: PlacedItemSave, def: StoreItemDef, animateDrop = false): void {
    const mesh = buildStoreItemMesh(def.id);
    const isTable = def.id === 'furn-table';
    this.cafeRoom.addPlacedDecor(
      record.uid,
      mesh,
      record.x,
      record.z,
      record.rotY,
      def.sizeX ?? 0.8,
      def.sizeZ ?? 0.8,
      isTable,
      animateDrop,
      () => this.editPlacedFurniture(record, def)
    );
    if (isTable) {
      this.tableCupState.set(record.uid, 'none');
      this.customers.addDynamicTableSeats(record.uid, record.x, record.z, record.rotY);
    }
    const added = this.cafeRoom.interactables.find((i) => i.id === record.uid);
    if (added) this.interactions.register(added);
  }

  // ==================== OVEN PENGHANGAT ====================
  private getOvenMatchMask(): boolean[] {
    return this.oven.slots.map((slot) => {
      if (!slot.occupied || slot.expired || !slot.drink) return false;
      if (slot.takeaway) {
        return this.customers.getPickupReadyCustomer(slot.drink) !== null;
      }
      return this.orders.findMatchingForDelivery('dine_in', slot.drink) !== undefined;
    });
  }

  private handleOvenInteract(ctx: InteractContext, pos: THREE.Vector3): void {
    if (isFinishedDrink(ctx.holding)) {
      const emptyIdx = this.oven.findFirstEmptySlot();
      if (emptyIdx === -1) {
        this.audio.playError();
        ctx.showToast('Semua 3 slot oven penghangat sudah penuh!');
        return;
      }
      const drink = this.getDrinkFromHeld(ctx.holding);
      if (!drink) return;
      this.oven.storeDrink(emptyIdx, ctx.holding, drink, isTakeawayCup(ctx.holding), ctx.holdingQuality);
      this.setHeldItem('none', null);
      this.cafeRoom.setOvenDoorOpen(true);
      window.setTimeout(() => this.cafeRoom.setOvenDoorOpen(false), 650);
      ctx.playHandAction();
      ctx.triggerHaptic(18);
      this.audio.playCupClink(pos);
      ctx.emitSteam(pos, 6, 0.7);
      ctx.showToast(`Minuman disimpan hangat di Oven Slot ${emptyIdx + 1} (90 dtk).`);
      return;
    }

    // Buka modal oven untuk melihat/mengambil/membuang
    this.isModalOpen = true;
    this.player.setActive(false);
    this.input.setActive(false);
    this.mobileControls.setVisible(false);
    this.cafeRoom.setOvenDoorOpen(true);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
    this.ovenUI.open(this.oven.slots, this.getOvenMatchMask());
  }

  private closeOvenModal(): void {
    this.ovenUI.close();
    this.cafeRoom.setOvenDoorOpen(false);
    this.isModalOpen = false;
    if (this.isPlaying) {
      this.player.setActive(true);
      this.input.setActive(true);
      this.mobileControls.setVisible(this.isMobile);
      if (!this.isMobile) this.requestDesktopPointerLock();
    }
  }

  private handleTakeFromOven(idx: number): void {
    if (this.holding !== 'none') {
      this.audio.playError();
      this.hud.showToast('Kosongkan tangan dulu sebelum mengambil dari oven.');
      return;
    }
    const taken = this.oven.takeSlot(idx);
    if (!taken) return;
    this.setHeldItem(taken.item, taken.quality);
    this.hands.triggerAction();
    this.audio.playCupClink(this.cafeRoom.positions.oven);
    if (this.isMobile) triggerHaptic(18);
    this.hud.showToast('Minuman hangat diambil dari oven! Kualitas asli tetap terjaga.');
    this.closeOvenModal();
  }

  private handleDiscardFromOven(idx: number): void {
    const taken = this.oven.takeSlot(idx);
    if (!taken) return;
    this.economy.recordWaste(2);
    this.audio.playError();
    this.hud.showToast('Minuman dingin dibuang (kerugian bahan $2).');
    this.ovenUI.render(this.oven.slots, this.getOvenMatchMask());
  }

  private openPosModal(): void {
    this.audio.unlock();
    this.isModalOpen = true;
    this.player.setActive(false);
    this.input.setActive(false);
    this.mobileControls.setVisible(false);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
    this.refreshPosModal();
    this.hud.setPosModalVisible(true);
  }

  private closePosModal(): void {
    this.isModalOpen = false;
    this.hud.setPosModalVisible(false);
    if (this.isPlaying) {
      this.player.setActive(true);
      this.input.setActive(true);
      this.mobileControls.setVisible(this.isMobile);
      if (!this.isMobile) this.requestDesktopPointerLock();
    }
  }

  private refreshPosModal(): void {
    this.hud.updatePosModal(
      this.economy.day,
      this.economy.phase,
      this.economy.stock,
      this.economy.loanDebt,
      this.economy.canTakeEmergencyLoan()
    );
  }

  private buyStock(key: StockKey): void {
    const res = this.economy.buyStockPack(key);
    this.hud.showToast(res.message);
    if (res.ok) {
      this.audio.playCashRegister(this.cafeRoom.positions.register);
      this.hud.setMoney(this.economy.money);
    } else {
      this.audio.playError();
    }
    this.refreshPosModal();
  }

  private takeLoan(): void {
    const res = this.economy.takeEmergencyLoan();
    this.hud.showToast(res.message);
    if (res.ok) {
      this.audio.playCashRegister();
      this.hud.setMoney(this.economy.money);
    }
    this.refreshPosModal();
  }

  private handleDayAction(): void {
    if (this.economy.phase === 'prep') {
      this.economy.startDay();
      this.hud.setDayPhase(this.economy.day, this.economy.phase);
      this.tutorial.onEvent('open_cafe');
      this.hud.showToast(`Hari ${this.economy.day} dimulai! Pelanggan pertama segera datang.`);
      this.closePosModal();
    } else if (this.economy.phase === 'open') {
      this.closeCurrentDay();
    }
  }

  private closeCurrentDay(): void {
    this.isModalOpen = true;
    this.isBrewing = false;
    this.hud.setBrewProgress(false, 0);
    this.player.setActive(false);
    this.input.setActive(false);
    this.mobileControls.setVisible(false);
    if (document.pointerLockElement === this.canvas) {
      document.exitPointerLock?.();
    }
    this.hud.setPosModalVisible(false);
    const totalWages = this.staff.getTotalDailyWages();
    const report = this.economy.closeDay(this.rating, totalWages);
    if (report.unpaidWagesToDebt > 0) {
      this.staff.applyUnpaidWagePenalty();
      this.hud.showToast(`Gaji kurang $${report.unpaidWagesToDebt.toFixed(0)} — masuk utang & moral staf turun.`);
    }
    this.hud.setMoney(this.economy.money);
    this.hud.setDayPhase(this.economy.day, this.economy.phase);
    this.hud.showDailyReport(report);
    this.persistSave();
  }

  private startNextDay(): void {
    this.hud.hideDailyReport();
    this.economy.advanceNextDay();
    this.orders.clearAll();
    this.taskQueue.clearAll();
    this.customers.clearAll();
    this.tableCupState.set('table-1', 'none');
    this.tableCupState.set('table-2', 'none');
    this.cafeRoom.setTableVisualCup('table-1', 'none');
    this.cafeRoom.setTableVisualCup('table-2', 'none');
    this.gameHour = TIME_CONFIG.startHour;
    this.setHeldItem('none', null);
    this.hud.setDayPhase(this.economy.day, this.economy.phase);
    this.hud.setClock(this.gameHour);
    this.hud.clearOrderTickets();
    this.hud.updateOrders([]);
    this.persistSave();
    this.isModalOpen = false;
    if (this.isPlaying) {
      this.player.setActive(true);
      this.input.setActive(true);
      this.mobileControls.setVisible(this.isMobile);
      if (!this.isMobile) this.requestDesktopPointerLock();
    }
    this.hud.showToast(`Selamat pagi! Hari ${this.economy.day} siap disiapkan.`);
  }

  // ==================== HANDLERS INTERAKSI ====================
  private setHeldItem(item: HeldItemType, quality: BrewQuality | null = null): void {
    this.holding = item;
    this.holdingQuality = quality;
    this.hands.setHolding(item);
    this.hud.setHolding(item);
    this.events.emit('player:holdingChanged', { item });
  }

  private handleTakeTakeawayCup(ctx: InteractContext): void {
    ctx.playHandAction();
    ctx.triggerHaptic(14);
    this.audio.playCupClink();
    if (ctx.holding === 'none') {
      if (this.economy.stock.cupTakeaway <= 0) {
        this.audio.playError();
        ctx.showToast('Stok gelas takeaway habis! Restock di Kasir.');
        return;
      }
      this.economy.stock.cupTakeaway -= 1;
      this.setHeldItem('cup_takeaway_empty', null);
      this.tutorial.onEvent('take_cup');
      ctx.showToast('Gelas takeaway diambil.');
    } else if (isEmptyCup(ctx.holding) && isTakeawayCup(ctx.holding)) {
      this.economy.stock.cupTakeaway += 1;
      this.setHeldItem('none', null);
      ctx.showToast('Gelas dikembalikan ke tumpukan.');
    }
  }

  private handleTakeCeramicCup(ctx: InteractContext): void {
    ctx.playHandAction();
    ctx.triggerHaptic(14);
    this.audio.playCupClink();
    if (ctx.holding === 'none') {
      if (this.economy.stock.cupCeramic <= 0) {
        this.audio.playError();
        ctx.showToast('Stok gelas keramik habis! Cuci gelas kotor atau restock di Kasir.');
        return;
      }
      this.economy.stock.cupCeramic -= 1;
      this.setHeldItem('cup_ceramic_empty', null);
      this.tutorial.onEvent('take_cup');
      ctx.showToast('Gelas keramik diambil.');
    } else if (isEmptyCup(ctx.holding) && isCeramicCup(ctx.holding)) {
      this.economy.stock.cupCeramic += 1;
      this.setHeldItem('none', null);
      ctx.showToast('Gelas keramik dikembalikan.');
    }
  }

  private handleTakeCroissant(ctx: InteractContext): void {
    ctx.playHandAction();
    ctx.triggerHaptic(14);
    this.audio.playCupClink();
    if (ctx.holding === 'none') {
      if (this.economy.stock.croissant <= 0) {
        this.audio.playError();
        ctx.showToast('Stok Croissant habis! Restock di Kasir.');
        return;
      }
      this.economy.stock.croissant -= 1;
      this.setHeldItem('croissant', null);
      ctx.showToast('Croissant hangat diambil! Sajikan ke pelanggan.');
    } else if (ctx.holding === 'croissant') {
      this.economy.stock.croissant += 1;
      this.setHeldItem('none', null);
      ctx.showToast('Croissant dikembalikan ke etalase.');
    }
  }

  private handleGrind(ctx: InteractContext, pos: THREE.Vector3): void {
    if (!isEmptyCup(ctx.holding)) {
      ctx.showToast('Ambil gelas kosong dulu (Takeaway / Keramik).');
      return;
    }
    if (this.economy.stock.beans <= 0) {
      this.audio.playError();
      ctx.showToast('Stok biji kopi habis! Restock di Kasir.');
      return;
    }
    this.economy.stock.beans -= 1;
    const next: HeldItemType = isTakeawayCup(ctx.holding)
      ? 'cup_takeaway_ground'
      : 'cup_ceramic_ground';
    this.setHeldItem(next, null);
    ctx.playHandAction();
    ctx.triggerHaptic(22);
    ctx.triggerMicroShake(0.014, 0.35);
    this.audio.playGrinder(pos);
    ctx.emitSteam(pos, 8, 0.65);
    this.tutorial.onEvent('grind');
    ctx.showToast('Kopi digiling! Lanjut seduh di Mesin Espresso.');
  }

  private handleEspresso(ctx: InteractContext, pos: THREE.Vector3): void {
    if (this.isBrewing) {
      // Stop & evaluate timing window!
      const p = this.brewProgress;
      this.isBrewing = false;
      this.hud.setBrewProgress(false, 0);
      const quality: BrewQuality =
        p < BREW_TIMING.perfectStart
          ? 'under'
          : p <= BREW_TIMING.perfectEnd
          ? 'perfect'
          : 'over';

      const next: HeldItemType = this.brewTargetTakeaway
        ? 'cup_takeaway_espresso'
        : 'cup_ceramic_espresso';
      this.setHeldItem(next, quality);
      ctx.playHandAction();
      ctx.triggerHaptic(quality === 'perfect' ? 30 : 18);
      ctx.emitSteam(pos, 12, 1.0);
      this.tutorial.onEvent('brew');
      if (quality === 'perfect') {
        ctx.showToast('Ekstraksi PAS! Crema sempurna (bonus tip).');
      } else if (quality === 'under') {
        ctx.showToast('Seduhan kurang lama (agak asam).');
      } else {
        ctx.showToast('Seduhan berlebih (agak pahit).');
      }
      return;
    }

    if (!isGroundCup(ctx.holding)) {
      ctx.showToast('Giling biji kopi dulu di Grinder.');
      return;
    }
    this.brewTargetTakeaway = isTakeawayCup(ctx.holding);
    this.setHeldItem('none', null);
    this.isBrewing = true;
    this.brewProgress = 0;
    this.brewSteamTimer = 0;
    this.audio.playEspressoSteam(pos, 1.3);
    this.orders.markBrewing('espresso');
    ctx.playHandAction();
    ctx.showToast('Menyeduh... tekan E / Tap saat indikator di zona hijau!');
  }

  private handleHotWater(ctx: InteractContext, pos: THREE.Vector3): void {
    if (!isEspressoCup(ctx.holding)) {
      ctx.showToast('Bawa Espresso untuk ditambah air panas menjadi Americano.');
      return;
    }
    if (this.economy.stock.water <= 0) {
      this.audio.playError();
      ctx.showToast('Stok air panas habis! Restock di Kasir.');
      return;
    }
    this.economy.stock.water -= 1;
    const next: HeldItemType = isTakeawayCup(ctx.holding)
      ? 'cup_takeaway_americano'
      : 'cup_ceramic_americano';
    this.setHeldItem(next, ctx.holdingQuality);
    ctx.playHandAction();
    ctx.triggerHaptic(18);
    this.audio.playEspressoSteam(pos, 0.7);
    ctx.emitSteam(pos, 10, 0.85);
    ctx.showToast('Air panas ditambahkan! Americano siap disajikan.');
  }

  private handleRegister(ctx: InteractContext, pos: THREE.Vector3): void {
    const waiting = this.customers.getWaitingOrderCustomer();
    if (waiting) {
      const prevActor = this.taskQueue.forceReleaseByTarget(waiting.order.id);
      if (prevActor) this.staff.cancelActorTaskById(prevActor);
      this.customers.confirmOrderTaken(waiting.customerId);
      ctx.playHandAction();
      ctx.triggerHaptic(18);
      this.audio.playCashRegister(pos);
      this.tutorial.onEvent('take_order');
      const drinkLabel = RECIPES[waiting.order.drink].name;
      const snackLabel = waiting.order.wantsSnack ? ' + Croissant' : '';
      const where = waiting.order.type === 'takeaway' ? 'Takeaway' : waiting.order.tableId === 'table-1' ? 'Meja 1' : 'Meja 2';
      ctx.showToast(`Pesanan diterima: ${waiting.order.customerName} — ${drinkLabel}${snackLabel} (${where}).`);
      return;
    }
    this.openPosModal();
  }

  private getDrinkFromHeld(item: HeldItemType): DrinkId | null {
    if (isEspressoCup(item)) return 'espresso';
    if (isAmericanoCup(item)) return 'americano';
    return null;
  }

  private canServePickup(holding: HeldItemType): boolean {
    if (holding === 'croissant') {
      return this.customers.getPickupSnackCustomer() !== null;
    }
    const drink = this.getDrinkFromHeld(holding);
    if (!drink || !isTakeawayCup(holding)) return false;
    return this.customers.getPickupReadyCustomer(drink) !== null;
  }

  private handlePickupServe(ctx: InteractContext, pos: THREE.Vector3): void {
    // Sajikan Croissant pendamping takeaway
    if (ctx.holding === 'croissant') {
      const snackTarget = this.customers.getPickupSnackCustomer();
      if (!snackTarget) {
        ctx.showToast('Belum ada pelanggan takeaway yang memesan Croissant.');
        return;
      }
      snackTarget.order.snackServed = true;
      this.setHeldItem('none', null);
      ctx.playHandAction();
      ctx.triggerHaptic(20);
      this.audio.playCupClink(pos);
      if (snackTarget.order.drinkServed) {
        const q = snackTarget.order.brewQuality ?? 'under';
        const tip = Math.round((BREW_TIMING.tipBonus[q] + (snackTarget.order.patienceLeft / snackTarget.order.patienceMax) * 1.5) * 10) / 10;
        this.customers.serveTakeaway(snackTarget.customerId);
        this.completePayment(snackTarget.order.price, tip, snackTarget.order.drink, snackTarget.order.customerName, pos, snackTarget.order.id);
      } else {
        ctx.showToast(`Croissant diberikan ke ${snackTarget.order.customerName}! Lanjut sajikan kopinya.`);
      }
      return;
    }

    const drink = this.getDrinkFromHeld(ctx.holding);
    if (!drink || !isTakeawayCup(ctx.holding)) {
      ctx.showToast('Siapkan kopi dalam Gelas Takeaway atau Croissant untuk pickup.');
      return;
    }
    const target = this.customers.getPickupReadyCustomer(drink);
    if (!target) {
      ctx.showToast('Belum ada pelanggan takeaway yang memesan minuman ini.');
      return;
    }

    const q = ctx.holdingQuality ?? 'under';
    target.order.brewQuality = q;
    target.order.drinkServed = true;
    this.setHeldItem('none', null);
    this.tutorial.onEvent('serve');
    ctx.playHandAction();
    ctx.triggerHaptic(24);

    if (target.order.snackServed) {
      const tip = Math.round((BREW_TIMING.tipBonus[q] + (target.order.patienceLeft / target.order.patienceMax) * 1.5) * 10) / 10;
      this.customers.serveTakeaway(target.customerId);
      this.completePayment(target.order.price, tip, drink, target.order.customerName, pos, target.order.id);
    } else {
      ctx.showToast(`Kopi diserahkan ke ${target.order.customerName}! Ambil Croissant di Etalase.`);
    }
  }

  private canServeTable(tableId: string, holding: HeldItemType): boolean {
    if (holding === 'croissant') {
      return this.customers.getDineInSnackOrder(tableId) !== undefined;
    }
    const drink = this.getDrinkFromHeld(holding);
    if (!drink || !isCeramicCup(holding)) return false;
    return this.orders.findMatchingForDelivery('dine_in', drink, tableId) !== undefined;
  }

  private handleTable(tableId: string, ctx: InteractContext, pos: THREE.Vector3): void {
    const st = this.tableCupState.get(tableId) ?? 'none';
    if (st === 'dirty' && ctx.holding === 'none') {
      this.tableCupState.set(tableId, 'none');
      this.cafeRoom.setTableVisualCup(tableId, 'none');
      this.setHeldItem('cup_dirty', null);
      ctx.playHandAction();
      ctx.triggerHaptic(16);
      this.audio.playCupClink(pos);
      ctx.showToast('Gelas kotor diambil. Cuci di Wastafel.');
      return;
    }

    if (ctx.holding === 'croissant') {
      const snackOrder = this.customers.getDineInSnackOrder(tableId);
      if (snackOrder) {
        snackOrder.snackServed = true;
        this.setHeldItem('none', null);
        ctx.playHandAction();
        ctx.triggerHaptic(20);
        this.audio.playCupClink(pos);
        if (snackOrder.drinkServed) {
          this.tableCupState.set(tableId, 'drinking');
          this.cafeRoom.setTableVisualCup(tableId, 'coffee');
          this.customers.serveDineIn(tableId, snackOrder.id);
        } else {
          ctx.showToast(`Croissant diantar ke ${tableId === 'table-1' ? 'Meja 1' : 'Meja 2'}! Lanjut sajikan kopinya.`);
        }
        return;
      }
    }

    const drink = this.getDrinkFromHeld(ctx.holding);
    if (drink && isCeramicCup(ctx.holding)) {
      const match = this.orders.findMatchingForDelivery('dine_in', drink, tableId);
      if (match) {
        const q = ctx.holdingQuality ?? 'under';
        match.brewQuality = q;
        match.drinkServed = true;
        match.tip = Math.round((BREW_TIMING.tipBonus[q] + (match.patienceLeft / match.patienceMax) * 1.5) * 10) / 10;
        this.setHeldItem('none', null);
        this.tutorial.onEvent('serve');
        this.cafeRoom.setTableVisualCup(tableId, 'coffee');
        ctx.playHandAction();
        ctx.triggerHaptic(22);
        if (match.snackServed) {
          this.tableCupState.set(tableId, 'drinking');
          this.customers.serveDineIn(tableId, match.id);
        } else {
          ctx.showToast(`Kopi diantar! Ambil Croissant di Etalase untuk melengkapi pesanan.`);
        }
        return;
      }
    }

    ctx.showToast(isFinishedDrink(ctx.holding) ? 'Pastikan memakai Gelas Keramik sesuai pesanan meja ini.' : 'Meja siap digunakan.');
  }

  private handleSink(ctx: InteractContext, pos: THREE.Vector3): void {
    if (ctx.holding === 'cup_dirty') {
      this.economy.stock.cupCeramic += 1;
      this.setHeldItem('none', null);
      ctx.playHandAction();
      ctx.triggerHaptic(20);
      this.audio.playEspressoSteam(pos, 0.55);
      ctx.emitSteam(pos, 8, 0.65);
      ctx.showToast('Gelas keramik dicuci bersih & kembali ke stok!');
    } else {
      ctx.showToast('Wastafel bersih. Bawa gelas kotor dari meja untuk dicuci.');
    }
  }

  private handleTrash(ctx: InteractContext, pos: THREE.Vector3): void {
    if (ctx.holding !== 'none' && ctx.holding !== 'cup_dirty') {
      this.setHeldItem('none', null);
      this.economy.recordWaste(2);
      ctx.playHandAction();
      ctx.triggerHaptic(20);
      this.audio.playError();
      ctx.emitSteam(pos, 5, 0.5);
      ctx.showToast('Item salah dibuang (kerugian bahan $2).');
    } else {
      ctx.showToast('Tempat sampah untuk membuang minuman salah.');
    }
  }

  private completePayment(
    price: number,
    tip: number,
    drink: DrinkId,
    customerName: string,
    soundPos?: THREE.Vector3,
    orderId?: string
  ): void {
    const custom = this.menuMgrUI.getMenu();
    const fb = this.menuMgrUI.getPriceFeedback(drink);
    const effectivePrice = custom[drink].price || price;
    const effectiveTip = Math.round(tip * fb.tipMul * 10) / 10;

    const { loanCut } = this.economy.recordSale(effectivePrice, effectiveTip);
    this.hud.setMoney(this.economy.money);
    this.audio.playCashRegister(soundPos);
    this.hud.spawnCoinFx(effectiveTip > 0.5 ? `+$${effectivePrice} + $${effectiveTip.toFixed(1)} Tip!` : `+$${effectivePrice}`);
    if (orderId) {
      this.hud.resolveOrderTicket(orderId, 'success');
    }

    // XP & level up
    this.xp += RECIPES[drink].xp;
    const req = xpForNextLevel(this.level);
    if (this.xp >= req) {
      this.xp -= req;
      this.level += 1;
      const bonus = this.level * ECONOMY_CONFIG.levelUpBonusPerLevel;
      const decoRewardId = this.level % 2 === 0 ? 'acc-plant' : 'acc-lamp';
      const decoDef = STORE_CATALOG.find((i) => i.id === decoRewardId);
      this.economy.money += bonus;
      this.inventory[decoRewardId] = (this.inventory[decoRewardId] ?? 0) + 1;
      this.hud.setMoney(this.economy.money);
      this.audio.playLevelUpFanfare();
      if (!this.reducedMotion) this.slowMoTimer = 0.75;
      this.isModalOpen = true;
      this.player.setActive(false);
      this.input.setActive(false);
      this.mobileControls.setVisible(false);
      if (document.pointerLockElement === this.canvas) document.exitPointerLock?.();
      const beat = this.storyEvents.checkStoryBeat(this.level);
      if (beat) {
        this.economy.money += beat.bonusMoney;
        this.hud.setMoney(this.economy.money);
        this.dialogueUI.openStoryBeat(beat);
      } else {
        this.hud.showLevelUp(this.level, bonus, decoDef?.name ?? 'Paket Dekorasi', this.reducedMotion);
      }
    }
    this.hud.setLevel(this.level, this.xp / xpForNextLevel(this.level));

    this.rating = Math.min(5.0, Math.round((this.rating + (tip >= 2 ? CUSTOMER_CONFIG.ratingGainPerfect : CUSTOMER_CONFIG.ratingGainOk)) * 100) / 100);
    this.hud.setRating(this.rating);

    if (loanCut > 0) {
      this.hud.showToast(`${customerName} membayar! Cicilan pinjaman -$${loanCut.toFixed(2)}`);
    }
    this.persistSave();
  }

  private setQuality(preset: QualityPreset): void {
    this.engine.applyQuality(preset);
    this.hud.setQuality(preset);
    this.hud.showToast(`Kualitas grafis: ${getQualityProfile(preset).label}`);
  }

  private cycleQuality(): void {
    const idx = QUALITY_ORDER.indexOf(this.engine.quality);
    this.setQuality(QUALITY_ORDER[(idx + 1) % QUALITY_ORDER.length]);
  }

  private toggleHeadBob(): void {
    this.player.headBobEnabled = !this.player.headBobEnabled;
    this.hud.setHeadBob(this.player.headBobEnabled);
  }

  private toggleShake(): void {
    this.player.microShakeEnabled = !this.player.microShakeEnabled;
    this.hud.setShakeEnabled(this.player.microShakeEnabled);
  }

  private toggleReducedMotion(): void {
    this.reducedMotion = !this.reducedMotion;
    this.hud.setReducedMotion(this.reducedMotion);
    this.persistSave();
  }

  private toggleAudio(): void {
    const nextMuted = !this.audio.isMuted();
    this.audio.setMuted(nextMuted);
    this.hud.setAudioEnabled(!nextMuted);
    this.persistSave();
  }

  private createInteractContext(): InteractContext {
    return {
      holding: this.holding,
      holdingQuality: this.holdingQuality,
      setHolding: (item, quality = null) => this.setHeldItem(item, quality),
      showToast: (msg) => this.hud.showToast(msg),
      emitSteam: (pos, count = 12, scale = 1.0) => {
        const mult = getQualityProfile(this.engine.quality).particleMultiplier;
        const scaledCount = Math.max(2, Math.round(count * mult));
        this.particles.emitBurst(pos, scaledCount, { scale });
      },
      playHandAction: () => this.hands.triggerAction(),
      triggerHaptic: (ms) => {
        if (this.isMobile) triggerHaptic(ms);
      },
      triggerMicroShake: (intensity, duration) => this.player.triggerMicroShake(intensity, duration),
    };
  }

  private performInteract(): void {
    if (!this.isPlaying || this.isModalOpen) return;
    if (this.isBrewing) {
      this.handleEspresso(this.createInteractContext(), this.cafeRoom.positions.espresso);
      return;
    }
    this.interactions.tryInteract(this.createInteractContext());
  }

  private startLoop(): void {
    this.lastTimestamp = performance.now();

    const tick = (now: number) => {
      this.rafId = requestAnimationFrame(tick);
      if (this.isTabHidden) return;

      const rawDt = (now - this.lastTimestamp) / 1000;
      this.lastTimestamp = now;
      let dt = Math.min(rawDt, 0.05);
      if (this.slowMoTimer > 0 && !this.reducedMotion) {
        this.slowMoTimer = Math.max(0, this.slowMoTimer - rawDt);
        dt *= 0.35;
      }

      if (this.cinematic.isActive()) {
        this.engine.setGradingMood('flashback');
        this.cinematic.update(dt, this.engine.camera);
        this.hands.update(dt, 0, false);
      } else if (this.isPlaying && !this.isModalOpen) {
        if (this.economy.phase === 'open') {
          this.gameHour += (TIME_CONFIG.gameMinutesPerSecond * dt) / 60;
          const inRush =
            this.activeWorldEvent === 'jam_sibuk' ||
            (this.gameHour >= CUSTOMER_CONFIG.morningRushStart && this.gameHour <= CUSTOMER_CONFIG.morningRushEnd) ||
            (this.gameHour >= CUSTOMER_CONFIG.afternoonRushStart && this.gameHour <= CUSTOMER_CONFIG.afternoonRushEnd);
          this.audio.setMusicMood(inRush ? 'jam_sibuk' : 'buka');
          if (this.gameHour >= TIME_CONFIG.dayEndHour) {
            this.closeCurrentDay();
          }
          this.hud.setClock(this.gameHour);
        } else {
          this.audio.setMusicMood(this.economy.phase === 'closed' ? 'tutup' : 'cozy');
        }

        // Dynamic Color Grading mood (UI & teks tidak ikut terpengaruh)
        const isNight = this.gameHour >= 18.5;
        this.city.setNightNeon(isNight);
        if (this.activeWorldEvent === 'hujan') {
          this.engine.setGradingMood('hujan');
        } else if (this.activeWorldEvent === 'mati_listrik') {
          this.engine.setGradingMood('malam');
        } else if (this.gameHour < 10.5) {
          this.engine.setGradingMood('pagi');
        } else if (this.gameHour < 16.0) {
          this.engine.setGradingMood('siang');
        } else if (this.gameHour < 18.5) {
          this.engine.setGradingMood('sore');
        } else {
          this.engine.setGradingMood('malam');
        }

        this.storyEvents.update(dt, this.economy.phase === 'open');

        // Progress brewing timing window
        if (this.isBrewing) {
          this.brewProgress += dt / BREW_TIMING.durationSec;
          this.brewSteamTimer -= dt;
          if (this.brewSteamTimer <= 0) {
            this.particles.emitBurst(this.cafeRoom.positions.espresso, 2, { scale: 0.7 });
            this.brewSteamTimer = 0.22;
          }
          this.hud.setBrewProgress(true, this.brewProgress);
          if (this.brewProgress >= 1.0) {
            this.handleEspresso(this.createInteractContext(), this.cafeRoom.positions.espresso);
          }
        }

        // Update delivery pipeline (paused when modal/menu paused)
        this.delivery.update(dt);
        this.city.update(dt);
        this.driveThru.update(dt, this.economy.phase === 'open');

        // Update oven timer hanya saat tidak pause
        this.oven.update(dt);
        const avgTemp = this.oven.getAverageTempRatio();
        this.cafeRoom.updateOvenVisuals(avgTemp, this.oven.slots.map((s) => s.occupied));
        if (this.oven.slots.some((s) => s.occupied && !s.expired)) {
          this.ovenSteamTimer -= dt;
          if (this.ovenSteamTimer <= 0) {
            const steamMult = Math.max(0.25, avgTemp);
            this.particles.emitBurst(this.cafeRoom.positions.oven, 1, { scale: 0.45 * steamMult });
            this.ovenSteamTimer = 0.9 / steamMult;
          }
        }

        const moveInput = this.input.sampleMovement();
        const combinedColliders = this.cafeRoom.colliders.concat(this.city.getVehicleColliders());
        const moveState = this.player.update(dt, moveInput, combinedColliders);
        this.hands.update(dt, moveState.speedRatio, moveState.sprinting);
        this.audio.updateListener(this.engine.camera);

        if (this.placingItem) {
          this.updatePlacementGhost();
        }

        this.customers.update(dt, this.economy.phase === 'open', this.gameHour, this.level, this.player.position);

        this.staffSyncTimer -= dt;
        if (this.staffSyncTimer <= 0 && this.economy.phase === 'open') {
          this.syncStaffTasks();
          this.staffSyncTimer = 0.5;
        }
        this.staff.update(dt, this.economy.phase === 'open', this.player.position);

        const target = this.placingItem
          ? null
          : this.interactions.update(this.engine.camera, this.holding, dt);
        this.hud.setInteractionTarget(target);
        this.mobileControls.setInteractionTarget(target);

        this.ticketUiTimer -= dt;
        if (this.ticketUiTimer <= 0) {
          const m = this.menuMgrUI.getMenu();
          this.hud.updateOrders(this.orders.getActiveOrders(), {
            espresso: m.espresso.name,
            americano: m.americano.name,
            croissant: m.croissant.name,
          });
          this.ticketUiTimer = 0.25;
        }
      } else if (!this.isPlaying) {
        const t = now * 0.00035;
        this.engine.camera.position.set(Math.sin(t) * 0.9, 1.82, 2.75 + Math.cos(t * 0.7) * 0.25);
        this.engine.camera.lookAt(0, 1.32, -1.6);
        this.hands.update(dt, 0, false);
      }

      if (this.storeUI.isVisible()) {
        this.storeUI.update(dt);
      }
      if (this.ovenUI.isVisible()) {
        this.ovenUiTimer -= dt;
        if (this.ovenUiTimer <= 0) {
          this.ovenUI.render(this.oven.slots, this.getOvenMatchMask());
          this.ovenUiTimer = 0.3;
        }
      }

      this.cafeRoom.update(dt, this.gameHour, this.engine.quality === 'low');
      this.engine.updateGrading(dt);
      this.particles.update(dt);
      this.hud.update(dt);
      this.engine.render();
    };

    this.rafId = requestAnimationFrame(tick);
  }

  public dispose(): void {
    cancelAnimationFrame(this.rafId);
    this.input.dispose();
    this.delivery.clearAll();
    this.audio.dispose();
    this.events.clear();
    this.engine.dispose();
  }
}

new MyCafeApp();
