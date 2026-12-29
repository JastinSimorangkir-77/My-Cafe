import * as THREE from 'three';
import { PLAYER_CONFIG } from '../config/balance';
import type { HeldItemType, Interactable, InteractContext, InteractVerb } from './Interactable';

export interface InteractionTarget {
  interactable: Interactable;
  verb: InteractVerb;
  distance: number;
}

interface HighlightBackup {
  mesh: THREE.Mesh;
  material: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseIntensity: number;
}

export class InteractionSystem {
  private readonly raycaster = new THREE.Raycaster();
  private readonly centerNdc = new THREE.Vector2(0, 0);
  private readonly interactables: Interactable[] = [];
  private readonly meshToInteractable = new Map<THREE.Object3D, Interactable>();
  private readonly raycastMeshes: THREE.Object3D[] = [];

  private currentTarget: InteractionTarget | null = null;
  private highlightedBackups: HighlightBackup[] = [];
  private highlightPulseTime = 0;

  constructor() {
    this.raycaster.far = PLAYER_CONFIG.interactDistance;
  }

  public register(item: Interactable): void {
    this.unregister(item.id);
    this.interactables.push(item);
    item.object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        this.meshToInteractable.set(child, item);
        this.raycastMeshes.push(child);
      }
    });
  }

  /** Menghapus objek dari raycast agar tidak meninggalkan referensi basi / memory leak */
  public unregister(id: string): void {
    const idx = this.interactables.findIndex((i) => i.id === id);
    if (idx === -1) return;
    const item = this.interactables[idx];
    if (this.currentTarget?.interactable.id === id) {
      this.clearHighlight();
      this.currentTarget = null;
    }
    item.object.traverse((child) => {
      if (child instanceof THREE.Mesh) {
        this.meshToInteractable.delete(child);
        const mIdx = this.raycastMeshes.indexOf(child);
        if (mIdx !== -1) this.raycastMeshes.splice(mIdx, 1);
      }
    });
    this.interactables.splice(idx, 1);
  }

  public update(camera: THREE.Camera, holding: HeldItemType, dt: number): InteractionTarget | null {
    this.raycaster.setFromCamera(this.centerNdc, camera);
    this.raycaster.far = PLAYER_CONFIG.interactDistance;

    const hits = this.raycaster.intersectObjects(this.raycastMeshes, false);
    let nextTarget: InteractionTarget | null = null;

    for (const hit of hits) {
      const interactable = this.meshToInteractable.get(hit.object);
      if (!interactable) continue;
      const verb = interactable.getVerb(holding);
      if (!verb) continue;
      nextTarget = {
        interactable,
        verb,
        distance: hit.distance,
      };
      break;
    }

    const prevId = this.currentTarget?.interactable.id ?? null;
    const nextId = nextTarget?.interactable.id ?? null;

    if (prevId !== nextId) {
      this.clearHighlight();
      if (nextTarget) {
        this.applyHighlight(nextTarget.interactable.object);
      }
      this.highlightPulseTime = 0;
    }

    this.currentTarget = nextTarget;

    if (this.highlightedBackups.length > 0) {
      this.highlightPulseTime += dt * 5.2;
      const pulse = 0.22 + Math.sin(this.highlightPulseTime) * 0.09;
      for (const b of this.highlightedBackups) {
        b.material.emissive.setHex(0xc4663f);
        b.material.emissiveIntensity = Math.max(b.baseIntensity, pulse);
      }
    }

    return nextTarget;
  }

  public getCurrentTarget(): InteractionTarget | null {
    return this.currentTarget;
  }

  public tryInteract(ctx: InteractContext): boolean {
    if (!this.currentTarget) return false;
    this.currentTarget.interactable.interact(ctx);
    return true;
  }

  public clear(): void {
    this.clearHighlight();
    this.currentTarget = null;
  }

  private applyHighlight(root: THREE.Object3D): void {
    root.traverse((child) => {
      if (!(child instanceof THREE.Mesh)) return;
      const mat = child.material;
      if (!(mat instanceof THREE.MeshStandardMaterial)) return;
      // Hindari menggandakan referensi material yang sama
      if (this.highlightedBackups.some((b) => b.material === mat)) return;

      this.highlightedBackups.push({
        mesh: child,
        material: mat,
        baseEmissive: mat.emissive.clone(),
        baseIntensity: mat.emissiveIntensity,
      });
    });
  }

  private clearHighlight(): void {
    for (const b of this.highlightedBackups) {
      b.material.emissive.copy(b.baseEmissive);
      b.material.emissiveIntensity = b.baseIntensity;
    }
    this.highlightedBackups = [];
  }
}
