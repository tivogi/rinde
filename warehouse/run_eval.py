import sys, time
from pathlib import Path
from ticket import evaluate
if __name__ == "__main__":
    t=time.time()
    evaluate.run(Path('../data/ticket.duckdb'), Path('../data/indec'), Path('../data/evaluation.json'))
    print(round(time.time()-t),'s')
