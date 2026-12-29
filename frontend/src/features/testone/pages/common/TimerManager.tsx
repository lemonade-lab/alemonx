import { CloseCircleIcon, FieldTimeIcon } from '../../../../components/icons';

const TimerManager = ({
  running,
  commandTasksInfo,
  onDel,
  addTask,
  stopAllCommandTasks
}: {
  running: number;
  commandTasksInfo: any[];
  onDel: (task: any) => void;
  addTask: () => void;
  stopAllCommandTasks: () => void;
}) => {
  return (
    <div className="mb-2 p-2 bg-(--theme-success-soft) text-(--theme-success-text) rounded text-xs  hover-lift">
      <div className="flex justify-between">
        <div className="font-semibold text-(--theme-success-text)">
          运行中的任务 ({running})
        </div>
        <div className="flex gap-2">
          <button type="button" aria-label="新建循环任务" onClick={addTask}>
            <FieldTimeIcon />
          </button>
          <button
            type="button"
            aria-label="停止所有循环任务"
            onClick={stopAllCommandTasks}
          >
            <CloseCircleIcon />
          </button>
        </div>
      </div>

      <div className="overflow-y-auto scrollbar max-h-48">
        {commandTasksInfo
          .filter(task => task.isRunning)
          .map(task => (
            <div
              key={task.id}
              className="mt-1 text-(--theme-success-text) hover-lift"
            >
              <div className="flex items-center">
                <div>📋 {task.name}</div>
              </div>
              <div>🔄 已执行: {task.executionCount} 次</div>

              <div className="flex items-center justify-between">
                <div className="flex">
                  {task.metadata && (
                    <div>⏱️ 频率: {task.metadata.frequency}秒</div>
                  )}
                </div>

                <button
                  type="button"
                  aria-label={`删除任务 ${task.name}`}
                  className="ml-auto cursor-pointer"
                  onClick={() => onDel(task)}
                >
                  <CloseCircleIcon />
                </button>
              </div>
            </div>
          ))}
      </div>
    </div>
  );
};

export default TimerManager;
