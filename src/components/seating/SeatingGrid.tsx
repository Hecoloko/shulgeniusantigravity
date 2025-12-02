import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Plus } from "lucide-react";

interface Assignment {
  seat_label: string;
  person_id: string | null;
  language: string;
  people?: {
    first_name: string;
    last_name: string;
    hebrew_name?: string;
  } | null;
}

interface SeatingGridProps {
  rows: number;
  columns: number;
  assignments: Assignment[];
  onSeatClick: (seatLabel: string) => void;
}

export const SeatingGrid = ({
  rows,
  columns,
  assignments,
  onSeatClick,
}: SeatingGridProps) => {
  const getRowLabel = (index: number) => String.fromCharCode(65 + index); // A, B, C, etc.

  const getAssignment = (seatLabel: string) => {
    return assignments.find((a) => a.seat_label === seatLabel);
  };

  const renderSeatContent = (seatLabel: string) => {
    const assignment = getAssignment(seatLabel);

    if (assignment?.person_id && assignment.people) {
      const name =
        assignment.language === "hebrew" && assignment.people.hebrew_name
          ? assignment.people.hebrew_name
          : `${assignment.people.first_name} ${assignment.people.last_name}`;

      return (
        <div className="text-center">
          <div className="text-xs font-medium text-muted-foreground mb-1">
            {seatLabel}
          </div>
          <div className="text-sm font-semibold">{name}</div>
        </div>
      );
    }

    return (
      <div className="text-center">
        <div className="text-xs font-medium text-muted-foreground mb-1">
          {seatLabel}
        </div>
        <Button
          variant="link"
          size="sm"
          className="text-primary p-0 h-auto"
          onClick={(e) => {
            e.stopPropagation();
            onSeatClick(seatLabel);
          }}
        >
          Assign
        </Button>
      </div>
    );
  };

  return (
    <div className="overflow-x-auto">
      <div className="inline-block min-w-full">
        {/* Column numbers header */}
        <div className="flex">
          <div className="w-12" /> {/* Empty cell for row labels */}
          {Array.from({ length: columns }).map((_, colIndex) => (
            <div
              key={colIndex}
              className="flex-shrink-0 w-32 text-center text-sm font-medium text-muted-foreground py-2"
            >
              {colIndex + 1}
            </div>
          ))}
          <div className="w-12 flex items-center justify-center">
            <Button variant="ghost" size="icon" className="h-8 w-8">
              <Plus className="h-4 w-4" />
            </Button>
          </div>
        </div>

        {/* Grid rows */}
        {Array.from({ length: rows }).map((_, rowIndex) => (
          <div key={rowIndex} className="flex">
            {/* Row label */}
            <div className="w-12 flex items-center justify-center text-sm font-medium text-muted-foreground">
              {getRowLabel(rowIndex)}
            </div>

            {/* Seats in row */}
            {Array.from({ length: columns }).map((_, colIndex) => {
              const seatLabel = `${getRowLabel(rowIndex)}${colIndex + 1}`;
              const assignment = getAssignment(seatLabel);

              return (
                <Card
                  key={colIndex}
                  className={`flex-shrink-0 w-32 h-24 m-1 flex items-center justify-center cursor-pointer transition-all hover:shadow-md ${
                    assignment?.person_id
                      ? "bg-primary/5 border-primary/20"
                      : "bg-card"
                  }`}
                  onClick={() => onSeatClick(seatLabel)}
                >
                  {renderSeatContent(seatLabel)}
                </Card>
              );
            })}

            {/* Add column button */}
            <div className="w-12" />
          </div>
        ))}
      </div>
    </div>
  );
};
