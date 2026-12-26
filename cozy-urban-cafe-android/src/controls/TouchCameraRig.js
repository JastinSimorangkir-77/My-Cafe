import * as THREE from 'three';

/**
 * First-person camera rig dengan exponential damping berbasis delta time
 * (konsisten di 60 Hz maupun 120 Hz). Pitch di-clamp -85° s.d. +85°.
 */
export class TouchCameraRig {
  constructor(camera) {
    this.camera = camera;
    this.camera.rotation.order = 'YXZ';

    this.position = new THREE.Vector3(0, 1.58, 0.9);
    this.targetYaw = -0.35;
    this.targetPitch = -0.05;
    this.currentYaw = this.targetYaw;
    this.currentPitch = this.targetPitch;

    this.pitchLimit = THREE.MathUtils.degToRad(85);
    this.lookDamping = 14.0;
    this.moveSpeed = 3.2;

    this.sync();
  }

  addLookDelta(dxPx, dyPx, sensitivity = 0.0042) {
    this.targetYaw -= dxPx * sensitivity;
    this.targetPitch = THREE.MathUtils.clamp(
      this.targetPitch - dyPx * sensitivity,
      -this.pitchLimit,
      this.pitchLimit
    );
  }

  update(dt, moveX, moveZ) {
    // Exponential damping independen frame rate (60Hz / 120Hz)
    const alpha = 1 - Math.exp(-this.lookDamping * dt);
    this.currentYaw += (this.targetYaw - this.currentYaw) * alpha;
    this.currentPitch += (this.targetPitch - this.currentPitch) * alpha;

    // Gerak mengikuti yaw kamera
    if (Math.abs(moveX) > 0.01 || Math.abs(moveZ) > 0.01) {
      const fwdX = -Math.sin(this.currentYaw);
      const fwdZ = -Math.cos(this.currentYaw);
      const rgtX = Math.cos(this.currentYaw);
      const rgtZ = -Math.sin(this.currentYaw);

      this.position.x += (fwdX * moveZ + rgtX * moveX) * this.moveSpeed * dt;
      this.position.z += (fwdZ * moveZ + rgtZ * moveX) * this.moveSpeed * dt;

      // Clamp lembut di dalam area kafe
      this.position.x = THREE.MathUtils.clamp(this.position.x, -4.0, 3.9);
      this.position.z = THREE.MathUtils.clamp(this.position.z, -1.0, 3.3);
    }

    this.sync();
  }

  sync() {
    this.camera.position.copy(this.position);
    this.camera.rotation.set(this.currentPitch, this.currentYaw, 0, 'YXZ');
  }
}
