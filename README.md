# 3D Home Wiring Simulator

**Home wiring in 3D, where a mistake only costs you a breaker.** Open up a wall, make up the boxes yourself, flip the switches and watch what the electricity does.

### [Open The 3D Home Wiring Simulator](https://mannp09.github.io/3d-home-wiring-simulator/)

![A cutaway wall with a panel, two switches and a lit bulb, and dots of current moving along the wires](preview.png)

A wiring diagram shows you one right answer. This one lets you try the wrong ones. Every joint you make goes to a circuit solver, so the light, the breaker and the tester all behave the way the circuit says they should, including when the light works and the wiring is still dangerous.

> **This is a teaching model with US 120 volt colors, not instructions for real work.** Local code and a licensed electrician decide. In a house, never work on a live circuit.

## What You Can Do

- **Wire six jobs.** One switch, a switch loop, a half switched outlet, two switches on one light, three switches, and a GFCI that protects the next outlet. Drag a copper end to a screw, or pick one end and then the other. Everything works from the keyboard too.
- **Get it wrong.** Touch hot to ground and hundreds of amps snap the breaker. Leave the neutral open and the light goes dark while its socket stays live.
- **See the current.** Dots follow every wire that carries current, and a flat diagram lights up in step with the wall. One sentence says what is happening and why.
- **Find the fault.** Six circuits with one hidden mistake each. The page tells you only what you could see. A pen tester tells you the rest.
- **Leak a few milliamps.** Raise the leak at an outlet and find the point where the GFCI notices. The breaker never does.
- **Share a circuit.** The address holds the job, the wiring and the switch positions.

## How It Works

**The solver.** Every wire, closed contact and bulb is a resistor. Joints under one screw or wire nut become one node. At each node the currents add up to zero (Kirchhoff's current law), which gives one linear equation per node, solved by Gaussian elimination in [`network.js`](src/core/network.js). Nothing about "dark but live" is scripted: with the neutral open no current flows, so there is no voltage drop across the filament, and the far side of the bulb sits at 120 volts.

**Goals are questions, not answers.** A level is finished when the circuit behaves, in every switch position. "Either switch always changes the light" is checked by solving all four positions. Swap two brass screws and it still passes. For the first level the tests try every possible state of the switch box and confirm that only the correct ones do.

**The breaker** opens above 15 amps. Every overcurrent in this wall is a dead short, a few hundred amps through about a quarter of an ohm, so it opens at once. The slow thermal trip of a mild overload is left out.

**The GFCI** compares the current on its two LINE contacts. Class A devices must not trip below 4 mA and must trip at 6 mA; this one trips at 5. The table on the page also shows the slowest trip the standard allows, `T = (20 / I)^1.43` seconds with `I` in milliamps. Test sends about 8 mA around the sensor through a 15,000 ohm resistor. With the feed on LOAD it refuses to reset, as modern devices do.

**Where it simplifies.** Loads are plain resistors: a 60 watt bulb is 240 ohms at any temperature. There is no capacitance, so a floating wire reads zero, while a real pen tester can light up on one, or miss a live one. Current in a house reverses 120 times a second; the dots run one way so the loop is easy to follow. Ground wires are already connected, box fill and wire gauge are not checked, and the parts are larger than life so you can reach the screws.

Sources for the facts: GFCI trip range and curve from [Schneider Electric](https://www.se.com/us/en/faqs/FA105578) and [Consulting-Specifying Engineer](https://www.csemag.com/articles/uls-new-gfci-classes/), LINE and LOAD reversal from [Leviton](https://leviton.com/support/resources/product-support/protection-devices-and-receptacles/gfci/video-gfci-line-load-reversal), the taped white wire (NEC 200.7) and switching only the hot (NEC 404.2) from [EC&M](https://www.ecmweb.com/national-electrical-code/code-basics/article/21265031/nec-requirements-for-switches) and the [Mike Holt forum](https://forums.mikeholt.com/threads/switch-loop-marking-grounded-wire.12501).

| Folder or file | Job |
|---|---|
| [`src/core/network.js`](src/core/network.js) | Node voltages and currents in any resistor network |
| [`src/core/circuit.js`](src/core/circuit.js), [`parts.js`](src/core/parts.js) | Turns a wall into a network; what is inside each device |
| [`src/core/protection.js`](src/core/protection.js) | When the breaker and the GFCI open, and when Reset works |
| [`src/core/wiring.js`](src/core/wiring.js) | Which wire end is where, and which moves are possible |
| [`src/core/goals.js`](src/core/goals.js), [`explain.js`](src/core/explain.js) | Checks the goals and writes the sentence |
| [`src/content/`](src/content) | The six jobs and six faults, as data |
| [`src/view/scene/`](src/view/scene) | The wall, devices, wires and light in three.js |
| [`src/view/`](src/view) | Hands, tester, diagram, table and page |

Plain JavaScript modules and three.js. No framework, no build step, nothing loaded from elsewhere.

## Run It

```sh
git clone https://github.com/mannp09/3d-home-wiring-simulator.git
cd 3d-home-wiring-simulator
npx serve .
```

Any static server works. Opening the file directly does not, because browsers block modules from `file://`.

```sh
npm test
```

The tests cover the truth table of every job, all six faults, both kinds of short, the GFCI from 1 to 30 mA, thousands of random moves, and links typed by hand.

## License

[MIT](LICENSE) © Mann Patel. [three.js](https://threejs.org) is under the [MIT License](vendor/three/LICENSE). The Manrope typeface is under the [SIL Open Font License](fonts/OFL.txt).
