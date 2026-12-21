// TypeScript declarations for @rfxcom2mqtt/rfxcom
// Hand-written; mirrors the public API surface of lib/index.js and lib/rfxcom.js.

import { EventEmitter } from 'events';

/** Bidirectional map produced by reflect(): name → number and number → name. */
export interface ReflectMap {
    [name: string]: number;
    [index: number]: any;
}

/** Options accepted by the RfxCom constructor. */
export interface RfxComOptions {
    debug?: boolean;
    concurrency?: number;
    timeout?: number;
    port?: any; // injected fake SerialPort in tests
    deviceParameters?: Record<string, any>;
    [key: string]: any;
}

/** Core device class. Extends Node's EventEmitter. */
export class RfxCom extends EventEmitter {
    constructor(device: string, options?: RfxComOptions);

    device: string;
    options: RfxComOptions;
    connected: boolean;
    initialising: boolean;
    receiving: boolean;
    initialiseWaitTime: number;
    firmwareVersion: number;
    transmitterPower: number;
    deviceNames: Record<number, string[][]>;
    packetNames: Record<number, string> & Record<string, number>;
    protocols: Record<number, Record<string, { bit: number; msg: number }>>;
    transmitters: Record<string, any>;

    initialise(callback?: () => void): void;
    open(): void;
    close(): void;
    flush(callback?: () => void): void;
    setDeviceParameter(
        packetName: string,
        subtypeName: string,
        id: string | number,
        parameter: string,
        value: any
    ): void;
    getDeviceParameter(
        packetType: number | string,
        subtype: string | number,
        id: string | number,
        parameter: string,
        defaultValue?: any
    ): any;
    nextMessageSequenceNumber(): number;
    enableRFXProtocols(protocols: any[] | any, callback?: () => void): void;
    configureRFX(
        rxFrequency: number | string,
        txPower: number,
        protocols: any[] | any,
        callback?: () => void
    ): void;
    saveRFXProtocols(callback?: () => void): void;
    resetRFX(callback?: (err: any) => void): number;
    getRFXStatus(callback?: (err: any) => void): number;
    startRFXReceiver(callback?: (err: any) => void): number;
    debugLog(message: string): void;

    // Catch-all for system + packet events (receive, status, lighting1, security1, …)
    on(event: string, listener: (...args: any[]) => void): this;
    emit(event: string, ...args: any[]): boolean;

    static dumpHex(buffer: number[], prefix?: string): string;
    static stringToBytes(str: string, byteCount?: number): { bytes: number[]; value: number };
    static bytesToUint48(bytes: number[]): number;
    static bytesToUint32(bytes: number[]): number;
}

/** Base class for all command transmitters. */
export class Transmitter {
    constructor(rfxcom: RfxCom, subtype: number | string, options?: Record<string, any>);

    packetType: string;
    packetNumber: number;
    subtype: number | string;
    options: Record<string, any>;
    rfxcom: RfxCom;

    isSubtype(subtypeName: string | string[]): boolean;
    setOption(newOptions: Record<string, any>): void;
    sendRaw(
        packetNumber: number,
        subtype: number,
        buffer: number[],
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;

    static splitAtSlashes(deviceId: string | string[]): string[];
}

/* ------------------------------------------------------------------ */
/* Constants / enums                                                  */
/* ------------------------------------------------------------------ */

export const security: {
    NORMAL: 0;
    NORMAL_DELAYED: 1;
    ALARM: 2;
    ALARM_DELAYED: 3;
    MOTION: 4;
    NO_MOTION: 5;
    PANIC: 6;
    END_PANIC: 7;
    IR: 8;
    ARM_AWAY: 9;
    ARM_AWAY_DELAYED: 10;
    ARM_HOME: 11;
    ARM_HOME_DELAYED: 12;
    DISARM: 13;
    X10_DOOR_WINDOW_SENSOR: 0;
    X10_MOTION_SENSOR: 1;
    X10_SECURITY_REMOTE: 2;
};

export const humidity: ReflectMap;   // NORMAL, COMFORT, DRY, WET
export const forecast: ReflectMap;   // NO_FORECAST, SUNNY, PARTLY_CLOUDY, CLOUDY, RAIN

export const rfxsensor: { TEMP: 0; AD: 1; VOLTAGE: 2; MESSAGE: 3 };

export const responseCode: {
    OK: 0;
    TX_DELAYED: 1;
    TX_LOCK_FAILED: 2;
    ILLEGAL_AC_ADDRESS: 3;
    UNKNOWN_COMMAND: 4;
    UNKNOWN_REMOTE_ID: 5;
    TIMEOUT: 6;
};

/** Look up the human-readable command name for a received packet. */
export function commandName(
    packetType: number,
    subtype: number,
    commandNumber: number
): string;

/** Return the raw command table for a remote-control subtype. */
export function remoteCommandDictionary(subtype: number): Record<number, string>;

/* ------------------------------------------------------------------ */
/* Transmitter classes                                                */
/* ------------------------------------------------------------------ */

/** Lighting1 (X10, ARC, ELRO, …) */
export class Lighting1 extends Transmitter {
    constructor(rfxcom: RfxCom, subtype: number | string, options?: Record<string, any>);
    switchOn(
        deviceId: string | string[],
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    switchOff(
        deviceId: string | string[],
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    increaseLevel(
        deviceId: string | string[],
        roomNumber?: number | ((err: any, response: any, seqnbr: number) => void),
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    decreaseLevel(
        deviceId: string | string[],
        roomNumber?: number | ((err: any, response: any, seqnbr: number) => void),
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    chime(
        deviceId: string | string[],
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    program(
        deviceId: string | string[],
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
}

/** Rfy / Somfy RTS blinds (RFY, RFYEXT, ASA) */
export class Rfy extends Transmitter {
    constructor(
        rfxcom: RfxCom,
        subtype: number | string,
        options?: { venetianBlindsMode?: 'EU' | 'US' }
    );
    up(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    down(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    stop(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    doCommand(
        deviceId: string,
        command: string | number,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    listRemotes(callback?: (err: any, response: any, seqnbr: number) => void): number;
    program(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    eraseAll(callback?: (err: any, response: any, seqnbr: number) => void): number;
    erase(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    venetianOpen(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    venetianClose(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    enableSunSensor(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    disableSunSensor(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
}

/** Security1 (X10 security, KD101, Visonic, …) */
export class Security1 extends Transmitter {
    constructor(rfxcom: RfxCom, subtype: number | string, options?: Record<string, any>);
    sendStatus(
        deviceId: string,
        status: number,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    sendPanic(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    cancelPanic(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    armSystemAway(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    disarmSystem(
        deviceId: string,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    switchLightOn(
        deviceId: string,
        channel: number,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
    switchLightOff(
        deviceId: string,
        channel: number,
        callback?: (err: any, response: any, seqnbr: number) => void
    ): number;
}

/* Remaining transmitter classes — constructor typed, methods added incrementally */
export class Lighting2 extends Transmitter {}
export class Lighting3 extends Transmitter {}
export class Lighting4 extends Transmitter {}
export class Lighting5 extends Transmitter {}
export class Lighting6 extends Transmitter {}
export class Blinds1 extends Transmitter {}
export class Blinds2 extends Transmitter {}
export class Chime1 extends Transmitter {}
export class Fan extends Transmitter {}
export class Curtain1 extends Transmitter {}
export class HomeConfort extends Transmitter {}
export class Edisio extends Transmitter {}
export class ActivLink extends Transmitter {}
export class FunkBus extends Transmitter {}
export class HunterFan extends Transmitter {}
export class Camera1 extends Transmitter {}
export class Remote extends Transmitter {}
export class Thermostat1 extends Transmitter {}
export class Thermostat2 extends Transmitter {}
export class Thermostat3 extends Transmitter {}
export class Thermostat4 extends Transmitter {}
export class Thermostat5 extends Transmitter {}
export class Radiator1 extends Transmitter {}
export class AsyncConfig extends Transmitter {}
export class AsyncData extends Transmitter {}
export class RawTx extends Transmitter {}

/* Subtype name → number maps (one per packet type, frozen) */
export const lighting1: ReflectMap & { transmitter: typeof Lighting1 };
export const lighting2: ReflectMap & { transmitter: typeof Lighting2 };
export const lighting3: ReflectMap & { transmitter: typeof Lighting3 };
export const lighting4: ReflectMap & { transmitter: typeof Lighting4 };
export const lighting5: ReflectMap & { transmitter: typeof Lighting5 };
export const lighting6: ReflectMap & { transmitter: typeof Lighting6 };
export const chime1: ReflectMap & { transmitter: typeof Chime1 };
export const fan: ReflectMap & { transmitter: typeof Fan };
export const curtain1: ReflectMap & { transmitter: typeof Curtain1 };
export const blinds1: ReflectMap & { transmitter: typeof Blinds1 };
export const rfy: ReflectMap & { transmitter: typeof Rfy };
export const homeConfort: ReflectMap & { transmitter: typeof HomeConfort };
export const edisio: ReflectMap & { transmitter: typeof Edisio };
export const activLink: ReflectMap & { transmitter: typeof ActivLink };
export const funkbus: ReflectMap & { transmitter: typeof FunkBus };
export const hunterFan: ReflectMap & { transmitter: typeof HunterFan };
export const security1: ReflectMap & { transmitter: typeof Security1 };
export const camera1: ReflectMap & { transmitter: typeof Camera1 };
export const remote: ReflectMap & { transmitter: typeof Remote };
export const blinds2: ReflectMap & { transmitter: typeof Blinds2 };
export const thermostat1: ReflectMap & { transmitter: typeof Thermostat1 };
export const thermostat2: ReflectMap & { transmitter: typeof Thermostat2 };
export const thermostat3: ReflectMap & { transmitter: typeof Thermostat3 };
export const thermostat4: ReflectMap & { transmitter: typeof Thermostat4 };
export const thermostat5: ReflectMap & { transmitter: typeof Thermostat5 };
export const radiator1: ReflectMap & { transmitter: typeof Radiator1 };
export const asyncconfig: ReflectMap & { transmitter: typeof AsyncConfig };
export const asyncdata: ReflectMap & { transmitter: typeof AsyncData };
export const rawtx: ReflectMap & { transmitter: typeof RawTx };

/* Sensor-only (receive-only) maps — no transmitter */
export const bbq1: ReflectMap;
export const temperatureRain1: ReflectMap;
export const temperature1: ReflectMap;
export const humidity1: ReflectMap;
export const temperatureHumidity1: ReflectMap;
export const tempHumBaro1: ReflectMap;
export const rain1: ReflectMap;
export const wind1: ReflectMap;
export const uv1: ReflectMap;
export const dateTime: ReflectMap;
export const elec1: ReflectMap;
export const elec23: ReflectMap;
export const elec4: ReflectMap;
export const elec5: ReflectMap;
export const weight1: ReflectMap;
export const cartelectronic: ReflectMap;
export const rfxSensor: ReflectMap;
export const rfxMeter: ReflectMap;
export const waterlevel: ReflectMap;
export const lightning: ReflectMap;
export const weather: ReflectMap;
export const solar: ReflectMap;
