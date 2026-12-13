import * as THREE from 'three';

const material = (color, roughness = .8) => new THREE.MeshStandardMaterial({ color, roughness });

function addMesh(parent, geometry, mat, position, scale, rotation) {
  const mesh = new THREE.Mesh(geometry, mat);
  mesh.position.set(...position);
  mesh.scale.set(...scale);
  if (rotation) mesh.rotation.set(...rotation);
  mesh.castShadow = true;
  mesh.receiveShadow = true;
  parent.add(mesh);
  return mesh;
}

export const creatures = [
      { name: 'Bulbasaur', species: 'GRASS · POISON', habitat: 'A calm companion with a seed bulb on its back', colors: ['#62a79b', '#9bcf72', '#4b8e63'], kind: 'grass', icon: '🌱', form: 'bulbasaur', need: 18, reward: 12 },
      { name: 'Charmander', species: 'FIRE', habitat: 'A bright little flame follows its every step', colors: ['#ed8a4c', '#ffc579', '#f35d32'], kind: 'fire', icon: '🔥', form: 'charmander', need: 26, reward: 18 },
      { name: 'Squirtle', species: 'WATER', habitat: 'A cheerful turtle with a sturdy shell', colors: ['#67b6d2', '#f5dc9e', '#8e674a'], kind: 'water', icon: '💧', form: 'squirtle', modelPath: 'assets/models/squirtle.glb', need: 22, reward: 15 },
      { name: 'Pikachu', species: 'ELECTRIC', habitat: 'Its bright cheeks crackle with energy', colors: ['#f2cd4d', '#fff0a0', '#d9574f'], kind: 'electric', icon: '⚡', form: 'pikachu', need: 32, reward: 24 },
      { name: 'Eevee', species: 'NORMAL', habitat: 'A fluffy, foxlike friend with curious eyes', colors: ['#a96f48', '#f2dfbd', '#704a37'], kind: 'normal', icon: '✦', form: 'eevee', need: 28, reward: 20 },
      { name: 'Oddish', species: 'GRASS · POISON', habitat: 'A tiny blue plant that loves moonlit walks', colors: ['#4967ad', '#6f9c48', '#db5e6f'], kind: 'grass', icon: '🍃', form: 'oddish', need: 38, reward: 30 }
    ];

export function makeCreature(data, animatedParts) {
      const group = new THREE.Group();
      const finish = (color, roughness = .48) => new THREE.MeshPhysicalMaterial({ color, roughness, clearcoat: .18, clearcoatRoughness: .32 });
      const main = finish(data.colors[0]);
      const light = finish(data.colors[1]);
      const accent = finish(data.colors[2]);
      const white = finish('#fffdf3', .3);
      const targets = [];
      const part = (geometry, mat, position, scale, rotation, animation) => {
        const mesh = addMesh(group, geometry, mat, position, scale, rotation);
        targets.push(mesh);
        if (animation) animatedParts.push({ mesh, ...animation });
        return mesh;
      };
      const ball = (mat, position, scale, rotation, animation) => part(new THREE.SphereGeometry(1, 32, 24), mat, position, scale, rotation, animation);
      const cone = (mat, position, scale, rotation, animation) => part(new THREE.ConeGeometry(1, 1, 12), mat, position, scale, rotation, animation);
      const tube = (points, color, radius = .018) => {
        const curve = new THREE.CatmullRomCurve3(points.map(([x, y, z]) => new THREE.Vector3(x, y, z)));
        return part(new THREE.TubeGeometry(curve, 20, radius, 7, false), finish(color, .4), [0, 0, 0], [1, 1, 1]);
      };
      const eyes = (y, z, spread, irisColor = '#352f42', eyeScale = 1) => {
        const iris = finish(irisColor, .38);
        for (const side of [-1, 1]) {
          ball(white, [side * spread, y, z], [.13 * eyeScale, .16 * eyeScale, .08]);
          ball(iris, [side * spread, y - .005, z + .064], [.074 * eyeScale, .095 * eyeScale, .035]);
          ball(finish('#211f28', .3), [side * spread, y - .005, z + .09], [.038 * eyeScale, .06 * eyeScale, .018]);
          ball(white, [side * spread - .02, y + .04, z + .105], [.022, .025, .012]);
        }
      };

      if (data.form === 'bulbasaur') {
        const spots = finish('#287869', .58);
        const bulb = finish('#50ad3a', .36);
        const bulbLight = finish('#79ca4d', .38);
        const vein = finish('#347d34', .48);
        const mouth = finish('#963d52', .38);
        const tongue = finish('#f08b9a', .4);
        const claw = finish('#f4eee0', .32);
        ball(main, [0, .79, 0], [.86, .62, 1.04]);
        ball(main, [0, 1.5, .52], [.68, .59, .59]);
        eyes(1.62, 1.005, .25, '#c73550', 1.12);
        ball(spots, [-.29, 1.91, .975], [.095, .17, .055], [0, 0, -.38]);
        ball(spots, [.29, 1.91, .975], [.095, .17, .055], [0, 0, .38]);
        ball(spots, [0, 2.04, .94], [.11, .13, .055]);
        ball(finish('#295f56', .4), [-.105, 1.39, 1.105], [.035, .025, .022]);
        ball(finish('#295f56', .4), [.105, 1.39, 1.105], [.035, .025, .022]);
        const mouthShape = new THREE.Shape();
        mouthShape.moveTo(-.31, .035);
        mouthShape.bezierCurveTo(-.18, -.07, .18, -.07, .31, .035);
        mouthShape.lineTo(.24, -.12);
        mouthShape.bezierCurveTo(.12, -.23, -.12, -.23, -.24, -.12);
        mouthShape.closePath();
        part(new THREE.ShapeGeometry(mouthShape, 18), mouth, [0, 1.31, 1.105], [1, 1, 1]);
        tube([[-.31, 1.345, 1.112], [-.16, 1.29, 1.125], [0, 1.27, 1.13], [.16, 1.29, 1.125], [.31, 1.345, 1.112]], '#743847', .022);
        ball(tongue, [0, 1.205, 1.13], [.15, .035, .018]);
        for (const side of [-1, 1]) cone(claw, [side * .22, 1.33, 1.16], [.035, .09, .03], [0, 0, side * .14]);
        for (const [x, z] of [[-.51, -.53], [.51, -.53], [-.55, .48], [.55, .48]]) ball(main, [x, .27, z], [.25, .31, .3]);
        for (const [x, y, z, sx, sy, tilt] of [[-.58, .91, .75, .1, .15, -.4], [.58, .91, .75, .1, .15, .4], [-.68, 1.01, .57, .08, .11, -.6], [.68, 1.01, .57, .08, .11, .6], [-.55, .35, .68, .08, .12, -.25], [.55, .35, .68, .08, .12, .25]]) {
          ball(spots, [x, y, z], [sx, sy, .035], [0, 0, tilt]);
        }
        for (const side of [-1, 1]) for (const toe of [-1, 0, 1]) ball(claw, [side * .55 + toe * .075, .105, .78], [.045, .045, .065]);
        ball(bulb, [0, 2.02, -.43], [.68, .77, .63]);
        ball(bulbLight, [-.31, 2.23, -.35], [.34, .48, .5], [0, 0, -.3]);
        ball(bulb, [.32, 2.2, -.37], [.38, .52, .48], [0, 0, .28]);
        for (const [x, y, rotation] of [[-.55, 1.83, -.75], [.55, 1.83, .75], [0, 1.72, 0]]) {
          ball(bulbLight, [x, y, -.42], [.2, .44, .12], [0, 0, rotation], { kind: 'leaf', sign: x < 0 ? -1 : 1 });
        }
        tube([[0, 2.66, -.12], [-.04, 2.43, .04], [-.1, 2.2, .16]], vein, .018);
        tube([[-.35, 2.52, -.08], [-.27, 2.3, .11], [-.22, 2.11, .18]], vein, .014);
        tube([[.35, 2.52, -.08], [.27, 2.3, .11], [.22, 2.11, .18]], vein, .014);
      } else if (data.form === 'charmander') {
        const bellyLine = finish('#d5a866', .58);
        const claw = finish('#f6d8a4', .36);
        ball(main, [0, .83, 0], [.48, .7, .43]);
        ball(main, [0, 1.78, .06], [.59, .56, .52]);
        eyes(1.84, .51, .22, '#4d8ec5', 1.05);
        ball(light, [0, 1.48, .52], [.28, .17, .11]);
        ball(finish('#3e352c', .4), [-.09, 1.48, .62], [.026, .02, .014]);
        ball(finish('#3e352c', .4), [.09, 1.48, .62], [.026, .02, .014]);
        ball(light, [0, .88, .407], [.31, .48, .075]);
        for (const y of [.57, .78, 1]) tube([[-.22, y + .04, .47], [0, y, .49], [.22, y + .04, .47]], '#d9aa6b', .012);
        for (const side of [-1, 1]) {
          ball(main, [side * .63, .93, .12], [.18, .38, .18], [0, 0, side * .34], { kind: 'arm', sign: side });
          ball(main, [side * .29, .25, .08], [.24, .32, .27]);
          ball(claw, [side * .29, .075, .32], [.06, .045, .06]);
        }
        ball(main, [.52, .52, -.24], [.43, .18, .18], [0, 0, .25]);
        ball(main, [.84, .66, -.36], [.3, .15, .16], [0, 0, .6]);
        const flame = new THREE.MeshStandardMaterial({ color: '#ff642d', emissive: '#ed3c13', emissiveIntensity: .65, roughness: .35 });
        const core = new THREE.MeshStandardMaterial({ color: '#ffe278', emissive: '#ff9e25', emissiveIntensity: .8, roughness: .3 });
        cone(flame, [1.12, .94, -.4], [.25, .68, .25], [0, 0, -.28]);
        cone(core, [1.12, .84, -.32], [.12, .42, .12], [0, 0, -.28]);
        ball(finish('#e96742', .5), [1.03, .67, -.31], [.18, .09, .16]);
        for (const [x, y] of [[.91, 1.34], [1.3, 1.17], [1.36, .72]]) ball(core, [x, y, -.34], [.035, .06, .035]);
      } else if (data.form === 'squirtle') {
        const seam = finish('#684b3b', .58);
        const claw = finish('#f7e9c9', .35);
        ball(main, [0, .82, 0], [.65, .67, .62]);
        ball(light, [0, .82, .57], [.44, .48, .13]);
        ball(main, [0, 1.72, .12], [.57, .55, .51]);
        eyes(1.8, .57, .21, '#54493f');
        ball(light, [0, 1.46, .57], [.26, .15, .11]);
        ball(finish('#354a4e', .4), [-.08, 1.45, .68], [.025, .02, .015]);
        ball(finish('#354a4e', .4), [.08, 1.45, .68], [.025, .02, .015]);
        ball(accent, [0, .9, -.48], [.64, .62, .3]);
        ball(light, [0, .9, -.68], [.51, .5, .14]);
        const shellRim = part(new THREE.TorusGeometry(.56, .075, 12, 36), light, [0, .91, -.69], [1, 1, .72]);
        tube([[-.39, 1.25, -.65], [-.23, 1.48, -.7], [0, 1.55, -.72], [.23, 1.48, -.7], [.39, 1.25, -.65]], seam, .018);
        tube([[-.5, .94, -.69], [-.26, .84, -.75], [0, .82, -.78], [.26, .84, -.75], [.5, .94, -.69]], seam, .016);
        for (const y of [.61, .83, 1.05]) tube([[-.25, y, .68], [0, y - .035, .71], [.25, y, .68]], '#d0b77e', .012);
        for (const side of [-1, 1]) {
          ball(main, [side * .76, .9, .06], [.27, .23, .3]);
          ball(main, [side * .39, .24, .16], [.28, .3, .31]);
          for (const toe of [-1, 0, 1]) ball(claw, [side * .39 + toe * .09, .105, .43], [.04, .04, .055]);
        }
        ball(main, [.59, .47, -.33], [.29, .19, .23], [0, 0, -.55]);
        ball(main, [.79, .37, -.42], [.22, .17, .18], [0, 0, -.6]);
        ball(light, [.58, .49, -.48], [.25, .13, .16], [0, 0, -.55]);
        group.rotation.y = -.32;
        shellRim.userData.shellRim = true;
      } else if (data.form === 'pikachu') {
        const dark = finish('#755039', .55);
        ball(main, [0, .77, 0], [.53, .67, .47]);
        ball(main, [0, 1.72, .08], [.58, .58, .5]);
        eyes(1.77, .52, .22, '#26252b', .8);
        for (const side of [-1, 1]) {
          ball(material('#d95350'), [side * .43, 1.53, .43], [.16, .16, .09]);
          ball(white, [side * .43 - .025, 1.57, .51], [.035, .045, .018]);
          cone(main, [side * .39, 2.37, .02], [.2, .8, .15], [0, 0, side * -.16], { kind: 'ear', sign: side });
          ball(finish('#eabf43', .4), [side * .39, 2.38, .105], [.105, .39, .04], [0, 0, side * -.16]);
          cone(material('#302c35'), [side * .44, 2.72, .02], [.115, .22, .095], [0, 0, side * -.16]);
          ball(main, [side * .34, .25, .02], [.22, .25, .27]);
          ball(dark, [side * .29, 1.03, -.35], [.17, .15, .045], [0, 0, side * -.4]);
          for (const toe of [-1, 0, 1]) ball(finish('#f7e7aa', .4), [side * .34 + toe * .06, .1, .25], [.035, .03, .045]);
        }
        ball(light, [0, .65, .46], [.3, .27, .08]);
        ball(finish('#473c33', .35), [0, 1.58, .595], [.045, .035, .028]);
        tube([[-.18, 1.42, .54], [-.1, 1.36, .56], [0, 1.35, .57], [.1, 1.36, .56], [.18, 1.42, .54]], '#604439', .018);
        const tailShape = new THREE.Shape();
        tailShape.moveTo(0, 0); tailShape.lineTo(.22, .18); tailShape.lineTo(.12, .44); tailShape.lineTo(.49, .62); tailShape.lineTo(.28, .85); tailShape.lineTo(.68, 1.02); tailShape.lineTo(.55, 1.22); tailShape.lineTo(.22, 1.03); tailShape.lineTo(.37, .81); tailShape.lineTo(0, .6); tailShape.lineTo(.16, .35); tailShape.lineTo(-.12, .16); tailShape.closePath();
        ball(dark, [.53, .57, -.31], [.2, .12, .13], [0, 0, -.3]);
        part(new THREE.ExtrudeGeometry(tailShape, { depth: .13, bevelEnabled: true, bevelSegments: 2, steps: 1, bevelSize: .04, bevelThickness: .04 }), main, [.48, .53, -.37], [.82, .82, .82], [0, 0, -.15]);
      } else if (data.form === 'eevee') {
        const innerEar = finish('#d98979', .5);
        const tuft = finish('#fff3db', .42);
        ball(main, [0, .78, 0], [.73, .52, .82]);
        ball(main, [0, 1.51, .5], [.55, .52, .5]);
        eyes(1.57, .91, .21, '#60422f', .82);
        ball(light, [0, 1.28, .94], [.28, .19, .15]);
        for (const side of [-1, 1]) {
          cone(main, [side * .38, 2.13, .14], [.25, .75, .2], [0, 0, side * -.22]);
          ball(innerEar, [side * .39, 2.12, .25], [.12, .38, .045], [0, 0, side * -.22]);
          ball(main, [side * .45, .25, .16], [.27, .28, .32]);
          for (const toe of [-1, 0, 1]) ball(tuft, [side * .45 + toe * .07, .105, .4], [.035, .035, .04]);
        }
        const mane = part(new THREE.TorusGeometry(.49, .22, 12, 28), light, [0, 1.18, .22], [1, 1, .8], [Math.PI / 2, 0, 0]);
        for (const [x, y, rotation] of [[-.36, 1.28, -.8], [-.22, 1.47, -.3], [0, 1.51, 0], [.22, 1.47, .3], [.36, 1.28, .8]]) {
          cone(tuft, [x, y, .28], [.14, .32, .13], [0, 0, rotation]);
        }
        ball(main, [.62, .92, -.48], [.45, .43, .39]);
        ball(light, [.71, 1.19, -.58], [.24, .28, .24]);
        animatedParts.push({ mesh: mane, kind: 'leaf', sign: 1 });
      } else if (data.form === 'oddish') {
        const spots = finish('#304987', .55);
        const vein = finish('#c2d58b', .46);
        ball(main, [0, .82, 0], [.7, .75, .65]);
        eyes(.97, .59, .23, '#bd4659', .86);
        ball(material('#342c43'), [0, .57, .64], [.1, .055, .035]);
        for (const [x, y, z, tilt] of [[-.46, .9, .42, -.5], [.46, .9, .42, .5], [-.53, .65, .26, -.8], [.53, .65, .26, .8], [0, 1.3, .27, 0]]) {
          ball(spots, [x, y, z], [.09, .15, .04], [0, 0, tilt]);
        }
        for (let i = 0; i < 5; i++) {
          const angle = i * Math.PI * 2 / 5 - Math.PI / 2;
          const x = Math.cos(angle) * .38;
          const z = Math.sin(angle) * .18 - .03;
          ball(accent, [x, 1.62 + (i % 2) * .12, z], [.19, .61, .12], [0, 0, -angle * .58], { kind: 'leaf', sign: x < 0 ? -1 : 1 });
          tube([[x * .88, 1.37, z + .08], [x, 1.63 + (i % 2) * .12, z + .105], [x * 1.08, 1.9 + (i % 2) * .12, z + .08]], '#c1d58a', .012);
        }
        for (const side of [-1, 1]) {
          ball(finish('#dfd1ca', .38), [side * .4, .2, .19], [.25, .16, .31]);
          ball(finish('#eee4d6', .32), [side * .4, .1, .43], [.12, .065, .12]);
        }
      }

      group.userData.hitTargets = targets;
      return group;
    }
