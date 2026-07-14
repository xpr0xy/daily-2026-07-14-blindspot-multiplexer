import * as THREE from 'three';

const feedTints = [0xa8b9a0, 0xb7aa83, 0x8ca4a8, 0xa5a089, 0x8fa99a, 0xb1a591, 0x8ea6a1, 0xa8aa8c, 0x9e9c8c, 0xa7b0a2, 0x9da989, 0x9ba5a7];

export class CityMultiplexer {
  readonly renderer: THREE.WebGLRenderer;
  readonly scene = new THREE.Scene();
  readonly cameras: THREE.PerspectiveCamera[] = [];
  readonly cars: THREE.Mesh[] = [];
  readonly carTracks: Array<{ axis: 'x' | 'z'; speed: number; min: number; max: number }> = [];
  private readonly feedRects: DOMRect[] = [];
  private readonly tintLights: THREE.HemisphereLight[] = [];
  private width = 1;
  private height = 1;

  constructor(canvas: HTMLCanvasElement) {
    this.renderer = new THREE.WebGLRenderer({
      canvas,
      antialias: false,
      alpha: false,
      preserveDrawingBuffer: true,
      powerPreference: 'default',
    });
    this.renderer.setPixelRatio(Math.min(window.devicePixelRatio, 1.35));
    this.renderer.setScissorTest(true);
    this.renderer.shadowMap.enabled = false;
    this.scene.background = new THREE.Color(0x1d241f);
    this.buildCity();
    this.buildCameras();
    this.resize();
  }

  private buildCity(): void {
    const ground = new THREE.Mesh(
      new THREE.PlaneGeometry(150, 120),
      new THREE.MeshLambertMaterial({ color: 0x59645a }),
    );
    ground.rotation.x = -Math.PI / 2;
    this.scene.add(ground);

    const roadMaterial = new THREE.MeshLambertMaterial({ color: 0x303a33 });
    const lineMaterial = new THREE.MeshBasicMaterial({ color: 0xd0c991 });
    for (const z of [-30, 0, 30]) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(150, 13), roadMaterial);
      road.rotation.x = -Math.PI / 2;
      road.position.set(0, 0.015, z);
      this.scene.add(road);
      const line = new THREE.Mesh(new THREE.PlaneGeometry(150, 0.24), lineMaterial);
      line.rotation.x = -Math.PI / 2;
      line.position.set(0, 0.025, z);
      this.scene.add(line);
    }
    for (const x of [-48, -16, 16, 48]) {
      const road = new THREE.Mesh(new THREE.PlaneGeometry(11, 120), roadMaterial);
      road.rotation.x = -Math.PI / 2;
      road.position.set(x, 0.02, 0);
      this.scene.add(road);
    }

    const buildingGeo = new THREE.BoxGeometry(1, 1, 1);
    const buildingMaterials = [
      new THREE.MeshLambertMaterial({ color: 0x8d998b }),
      new THREE.MeshLambertMaterial({ color: 0xa49b7d }),
      new THREE.MeshLambertMaterial({ color: 0x738b7e }),
    ];
    let block = 0;
    for (let gx = -2; gx <= 2; gx += 1) {
      for (let gz = -1; gz <= 1; gz += 1) {
        const x = gx * 31 + (gx >= 0 ? 1 : -1) * 1.5;
        const z = gz * 30 + 15;
        if (Math.abs(x + 16) < 8 || Math.abs(x - 16) < 8) continue;
        const h = 7 + ((block * 11) % 16);
        const building = new THREE.Mesh(buildingGeo, buildingMaterials[block % buildingMaterials.length]);
        building.scale.set(18 + (block % 3) * 3, h, 15);
        building.position.set(x, h / 2, z);
        this.scene.add(building);
        block += 1;
      }
    }

    const lampGeo = new THREE.CylinderGeometry(0.13, 0.18, 7, 5);
    const lampMat = new THREE.MeshBasicMaterial({ color: 0xd9d29a });
    for (let i = 0; i < 24; i += 1) {
      const lamp = new THREE.Mesh(lampGeo, lampMat);
      const lane = i % 3;
      lamp.position.set(-68 + (i % 8) * 19, 3.5, -36 + lane * 30);
      this.scene.add(lamp);
    }

    const carGeo = new THREE.BoxGeometry(3.2, 1.2, 1.7);
    const carMats = [0x9e9a73, 0x657b72, 0x8a6758, 0x798284].map((color) => new THREE.MeshLambertMaterial({ color }));
    for (let i = 0; i < 14; i += 1) {
      const car = new THREE.Mesh(carGeo, carMats[i % carMats.length]);
      const horizontal = i % 3 !== 0;
      if (horizontal) {
        car.position.set(-67 + ((i * 13) % 130), 0.75, [-33, -3, 27][i % 3]);
        this.carTracks.push({ axis: 'x', speed: 5 + (i % 4) * 1.3, min: -72, max: 72 });
      } else {
        car.rotation.y = Math.PI / 2;
        car.position.set([-51, -19, 13, 45][i % 4], 0.75, -52 + ((i * 17) % 100));
        this.carTracks.push({ axis: 'z', speed: 4.5 + (i % 5), min: -57, max: 57 });
      }
      this.cars.push(car);
      this.scene.add(car);
    }

    const ambient = new THREE.AmbientLight(0xa8b3a8, 2.25);
    this.scene.add(ambient);
    for (let i = 0; i < 12; i += 1) {
      const light = new THREE.HemisphereLight(feedTints[i], 0x171a17, 1.15);
      light.visible = false;
      this.tintLights.push(light);
      this.scene.add(light);
    }
  }

  private buildCameras(): void {
    const positions: Array<[number, number, number, number, number, number]> = [
      [-70, 29, -45, -30, 0, -10], [-30, 20, -44, 5, 0, -25], [18, 24, -48, 35, 0, -12], [68, 26, -34, 31, 0, 2],
      [-66, 18, 4, -28, 0, 12], [-25, 30, 6, 0, 0, 0], [24, 19, 8, 4, 0, 18], [69, 31, 2, 30, 0, 18],
      [-65, 25, 50, -31, 0, 22], [-21, 18, 49, 4, 0, 27], [25, 29, 51, 5, 0, 19], [69, 21, 46, 35, 0, 19],
    ];
    positions.forEach(([x, y, z, tx, ty, tz]) => {
      const camera = new THREE.PerspectiveCamera(46, 1.7, 1, 240);
      camera.position.set(x, y, z);
      camera.lookAt(tx, ty, tz);
      this.cameras.push(camera);
    });
  }

  cacheRects(elements: HTMLElement[]): void {
    this.feedRects.length = 0;
    elements.forEach((element) => this.feedRects.push(element.getBoundingClientRect()));
  }

  resize(): void {
    this.width = window.innerWidth;
    this.height = window.innerHeight;
    this.renderer.setSize(this.width, this.height, false);
  }

  update(dt: number): void {
    for (let i = 0; i < this.cars.length; i += 1) {
      const car = this.cars[i];
      const track = this.carTracks[i];
      car.position[track.axis] += track.speed * dt;
      if (car.position[track.axis] > track.max) car.position[track.axis] = track.min;
    }
  }

  render(online: boolean[], gain: number): void {
    this.renderer.setScissorTest(false);
    this.renderer.setClearColor(0x080b09, 1);
    this.renderer.clear();
    this.renderer.setScissorTest(true);
    for (let i = 0; i < this.feedRects.length; i += 1) {
      const rect = this.feedRects[i];
      if (rect.width < 2 || rect.height < 2 || rect.bottom < 0 || rect.top > this.height) continue;
      const left = Math.round(rect.left);
      const bottom = Math.round(this.height - rect.bottom);
      const width = Math.round(rect.width);
      const height = Math.round(rect.height);
      this.renderer.setViewport(left, bottom, width, height);
      this.renderer.setScissor(left, bottom, width, height);
      this.renderer.setClearColor(online[i] ? 0x111612 : 0x080a08, 1);
      this.renderer.clear();
      if (!online[i]) continue;
      const camera = this.cameras[i];
      camera.aspect = width / Math.max(1, height);
      camera.updateProjectionMatrix();
      this.tintLights[i].visible = true;
      this.tintLights[i].intensity = 0.55 + gain;
      this.renderer.render(this.scene, camera);
      this.tintLights[i].visible = false;
    }
  }
}
