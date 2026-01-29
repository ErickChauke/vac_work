export interface StockTake {
    officeId: number;
    userId: number;
    dateStart: Date;
    dateEnd: Date;
}

export interface StockTakeItem {
    itemId: number;
    expected: number;
    actualStock: number;
}