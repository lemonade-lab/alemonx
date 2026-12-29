import { CloseCircleIcon, FieldTimeIcon } from '../../../../components/icons';
/**
 * @returns
 */
const TimerManagerTip = ({
  open,
  count,
  onClose,
  addTask
}: {
  open: boolean;
  count: number;
  onClose: () => void;
  addTask: () => void;
}) => {
  return (
    <div className="absolute z-10 left-1/2 transform -translate-x-1/2 top-[3.2rem] animated fadeIn">
      {open && (
        <div className="testone-timer-tip flex items-center gap-2 text-xs text-(--theme-success-text) justify-center animated zoomIn hover-lift">
          <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
          <div>任务运行中 ({count})</div>
          <button
            type="button"
            aria-label="新建循环任务"
            className="cursor-pointer text-(--theme-warning-text) flex items-center"
            onClick={e => {
              e.stopPropagation();
              addTask();
            }}
          >
            <FieldTimeIcon />
          </button>
          <button
            type="button"
            aria-label="停止所有循环任务"
            className=" text-(--theme-danger-text) cursor-pointer flex items-center"
            onClick={e => {
              e.stopPropagation();
              onClose();
            }}
          >
            <CloseCircleIcon />
          </button>
        </div>
      )}
    </div>
  );
};

export default TimerManagerTip;
