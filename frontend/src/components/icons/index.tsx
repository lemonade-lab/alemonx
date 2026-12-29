import { icon } from './factory'
export type { WorkbenchIcon } from './factory'
export {
  X,
  Minus,
  LogOut,
  RefreshCw,
  Square,
  LockKeyhole,
  UserRound,
  CloseIcon
} from './core'
const checkPath = 'm4 12 5 5L20 6'
const checkCircle2Path = 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M7 12l3 3 7-7'
const xCirclePath = 'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M8 8l8 8m0-8-8 8'
const copyPath = 'M9 8h12v13H9zM15 5V3H3v13h3'
const trash2Path = 'M3 6h18M9 6V3h6v3M5 6l1 15h12l1-15m-9 4v7m4-7v7'
const downloadPath = 'M12 3v12m-5-5 5 5 5-5M4 15v5h16v-5'
const pencilPath = 'm4 16 13-13 4 4L8 20l-5 1zM14 6l4 4M13 21h8'
const keyRoundPath =
  'M10 5a6 6 0 1 1 2 10l-3 3H6v3H2v-4l7-7a6 6 0 0 1 1-5M16 8h.1'
const plusPath = 'M3 12h18M12 3v18'
const circleQuestionMarkPath =
  'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0M9 9a3 3 0 1 1 4 3q-1 .5-1 2M12 17h.01'
const botPath =
  'M12 3v4m-2-4h4M7 7h10q3 0 3 3v7q0 3-3 3H7q-3 0-3-3v-7q0-3 3-3M2 12v3m20-3v3M9 12v2m6-2v2m-5 3h4'
const searchPath = 'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0M15 15l6 6'
const sendPath = 'M3 3l19 9-19 9 3-9zM6 12h15'
const settingsPath =
  'M10 2h4l1 3 2 1 3-.4 2 3.5-2 2v2l2 2-2 3.5-3-.6-2 1-1 3h-4l-1-3-2-1-3 .6-2-3.5 2-2v-2l-2-2 2-3.5 3 .4 2-1zM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0'
const tagsPath = 'M2 6h8l8 8-8 8-8-8zM6 2h6l10 10M6 10h.1'

// 测试台行内图标
export const AudioIcon = icon(
  'AudioIcon',
  'M9 6a3 3 0 0 1 6 0v6a3 3 0 0 1-6 0ZM5 11a7 7 0 0 0 14 0M12 18v4M9 22h6',
  true
)
export const CheckIcon = icon('CheckIcon', checkPath, true)
export const CheckCircleIcon = icon('CheckCircleIcon', checkCircle2Path, true)
export const ClearIcon = icon(
  'ClearIcon',
  'm3 14 11-11 7 7-11 11H9zM8 9l7 7M10 21h11',
  true
)
export const CloseCircleIcon = icon('CloseCircleIcon', xCirclePath, true)
export const CopyIcon = icon('CopyIcon', copyPath, true)
export const DeleteIcon = icon('DeleteIcon', trash2Path, true)
export const DownloadIcon = icon('DownloadIcon', downloadPath, true)
export const EditIcon = icon('EditIcon', pencilPath, true)
export const FieldTimeIcon = icon(
  'FieldTimeIcon',
  'M21 13a9 9 0 1 1-18 0 9 9 0 1 1 18 0M12 8v5l4 2M10 2h4m4 4 2-2',
  true
)
export const KeyIcon = icon('KeyIcon', keyRoundPath, true)
export const OrderedListIcon = icon(
  'OrderedListIcon',
  'M9 5h12M9 12h12M9 19h12M3 4l1-1v4m-2 4q3-3 3 0l-3 3h3m-3 3h3l-2 2q4 1 0 3',
  true
)
export const PlusIcon = icon('PlusIcon', plusPath, true)
export const ProfileIcon = icon(
  'ProfileIcon',
  'M4 3h16v18H4zM8 8h8m-8 4h8m-8 4h4',
  true
)
export const QuestionCircleIcon = icon(
  'QuestionCircleIcon',
  circleQuestionMarkPath,
  true
)
export const RobotIcon = icon('RobotIcon', botPath, true)
export const SearchIcon = icon('SearchIcon', searchPath, true)
export const SendIcon = icon('SendIcon', sendPath, true)
export const SettingIcon = icon('SettingIcon', settingsPath, true)
export const TagIcon = icon('TagIcon', 'M3 3h9l10 10-9 9L3 12zM8 8h.1', true)
export const TagsIcon = icon('TagsIcon', tagsPath, true)
export const ThunderboltIcon = icon(
  'ThunderboltIcon',
  'M14 2 4 14h7l-1 8 10-12h-7z',
  true
)

// 工作台通用图标
export const Check = icon('Check', checkPath)
export const CheckCircle2 = icon('CheckCircle2', checkCircle2Path)
export const XCircle = icon('XCircle', xCirclePath)
export const Copy = icon('Copy', copyPath)
export const Trash2 = icon('Trash2', trash2Path)
export const Download = icon('Download', downloadPath)
export const Pencil = icon('Pencil', pencilPath)
export const KeyRound = icon('KeyRound', keyRoundPath)
export const Plus = icon('Plus', plusPath)
export const CircleQuestionMark = icon(
  'CircleQuestionMark',
  circleQuestionMarkPath
)
export const Bot = icon('Bot', botPath)
export const Search = icon('Search', searchPath)
export const Send = icon('Send', sendPath)
export const Settings = icon('Settings', settingsPath)
export const Tags = icon('Tags', tagsPath)

// 方向与窗口布局
export const ArrowDown = icon('ArrowDown', 'M12 3v17m-7-7 7 7 7-7')
export const ArrowLeft = icon('ArrowLeft', 'M21 12H4m7-7-7 7 7 7')
export const ArrowRight = icon('ArrowRight', 'M3 12h17m-7-7 7 7-7 7')
export const ArrowUp = icon('ArrowUp', 'M12 21V4m-7 7 7-7 7 7')
export const ArrowUpRight = icon('ArrowUpRight', 'M5 19 19 5M7 5h12v12')
export const ArrowRightLeft = icon(
  'ArrowRightLeft',
  'M3 7h17m-4-4 4 4-4 4M21 17H4m4-4-4 4 4 4'
)
export const ArrowUpDown = icon(
  'ArrowUpDown',
  'M7 21V4M3 8l4-4 4 4M17 3v17m-4-4 4 4 4-4'
)
export const ChevronDown = icon('ChevronDown', 'M5 9l7 7 7-7')
export const ChevronRight = icon('ChevronRight', 'M9 5l7 7-7 7')
export const ExternalLink = icon(
  'ExternalLink',
  'M11 5H5Q3 5 3 7v12q0 2 2 2h12q2 0 2-2v-6M14 3h7v7M10 14 21 3'
)
export const Maximize2 = icon(
  'Maximize2',
  'M14 3h7v7m0-7-7 7M3 14v7h7m-7 0 7-7'
)
export const Minimize2 = icon(
  'Minimize2',
  'M21 3l-7 7m0-7v7h7M3 21l7-7m0 7v-7H3'
)
export const Menu = icon('Menu', 'M3 5h18M3 12h18M3 19h18')
export const PanelLeftClose = icon(
  'PanelLeftClose',
  'M5 4H19Q22 4 22 7V17Q22 20 19 20H5Q2 20 2 17V7Q2 4 5 4ZM9 4v16m8-11-3 3 3 3'
)
export const PanelLeftOpen = icon(
  'PanelLeftOpen',
  'M5 4H19Q22 4 22 7V17Q22 20 19 20H5Q2 20 2 17V7Q2 4 5 4ZM9 4v16m5-11 3 3-3 3'
)
export const PanelRightClose = icon(
  'PanelRightClose',
  'M5 4H19Q22 4 22 7V17Q22 20 19 20H5Q2 20 2 17V7Q2 4 5 4ZM15 4v16M7 9l3 3-3 3'
)
export const PanelRightOpen = icon(
  'PanelRightOpen',
  'M5 4H19Q22 4 22 7V17Q22 20 19 20H5Q2 20 2 17V7Q2 4 5 4ZM15 4v16M10 9l-3 3 3 3'
)
export const PanelsTopLeft = icon(
  'PanelsTopLeft',
  'M5 3h14q3 0 3 3v12q0 3-3 3H5q-3 0-3-3V6q0-3 3-3ZM2 9h20M9 9v12'
)
export const LayoutDashboard = icon(
  'LayoutDashboard',
  'M3 3h7v10H3zM14 3h7v6h-7zM3 17h7v4H3zM14 13h7v8h-7z'
)
export const House = icon(
  'House',
  'M3 10l9-8 9 8v9q0 2-2 2h-4v-7H9v7H5q-2 0-2-2z'
)
export const GripVertical = icon(
  'GripVertical',
  'M8.35 5a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0ZM8.35 12a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0ZM8.35 19a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0ZM14.35 5a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0ZM14.35 12a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0ZM14.35 19a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0Z'
)
export const MoreHorizontal = icon(
  'MoreHorizontal',
  'M4.35 12a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0ZM11.35 12a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0ZM18.35 12a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0Z'
)
export const MoreVertical = icon(
  'MoreVertical',
  'M11.35 5a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0ZM11.35 12a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0ZM11.35 19a.65 .65 0 1 0 1.3 0 .65 .65 0 1 0-1.3 0Z'
)

// 状态与操作
export const Activity = icon('Activity', 'M2 12h5l3-9 4 18 3-9h5')
export const AlertTriangle = icon(
  'AlertTriangle',
  'M10 4q2-3 4 0l8 14q1 3-2 3H4q-3 0-2-3ZM12 9v4m0 4v.1'
)
export const Circle = icon(
  'Circle',
  'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0Z'
)
export const CircleAlert = icon(
  'CircleAlert',
  'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7v6m0 4v.1'
)
export const Info = icon(
  'Info',
  'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM12 7v.1M11 11h1v6h1'
)
export const Bell = icon(
  'Bell',
  'M5 10a7 7 0 0 1 14 0q0 5 2 7H3q2-2 2-7ZM10 21q2 2 4 0'
)
export const LoaderCircle = icon('LoaderCircle', 'M21 12a9 9 0 1 1-9-9')
export const History = icon('History', 'M3 4v6h6M3 10a9 9 0 1 1 1 7M12 7v5l4 2')
export const RotateCcw = icon('RotateCcw', 'M3 4v6h6M3 10a9 9 0 1 1 2 8')
export const RotateCw = icon('RotateCw', 'M21 4v6h-6m6 0a9 9 0 1 0-2 8')
export const Undo2 = icon('Undo2', 'M9 4 3 10l6 6M3 10h11q7 0 7 7v3')
export const Pause = icon('Pause', 'M8 4v16M16 4v16')
export const Play = icon('Play', 'M6 4q0-2 2-1l13 8q1 1 0 2L8 21q-2 1-2-1z')
export const Power = icon('Power', 'M12 2v10M7 5a9 9 0 1 0 10 0')
export const Pin = icon(
  'Pin',
  'M9 3h11q1 0 1 1v1l-3 2-2 6 2 3H5l2-3 2-6-2-2V3ZM12 16l-2 6'
)
export const Eye = icon(
  'Eye',
  'M2 12Q12-4 22 12 12 28 2 12ZM15 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'
)
export const EyeOff = icon(
  'EyeOff',
  'M3 3l18 18M9 5q7-3 13 7l-2 3M5 8l-3 4q6 10 14 7M9 10a3 3 0 0 0 5 5'
)
export const ZoomIn = icon(
  'ZoomIn',
  'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6M7 10h6m-3-3v6'
)
export const ZoomOut = icon(
  'ZoomOut',
  'M17 10a7 7 0 1 1-14 0 7 7 0 1 1 14 0ZM15 15l6 6M7 10h6'
)
export const FlipHorizontal = icon(
  'FlipHorizontal',
  'M12 2v3m0 4v6m0 4v3M3 19 8 5v14zM21 19 16 5v14z'
)
export const FlipVertical = icon(
  'FlipVertical',
  'M2 12h3m4 0h6m4 0h3M5 3l14 5H5zM5 21l14-5H5z'
)
export const Scan = icon(
  'Scan',
  'M3 9V5q0-2 2-2h4m6 0h4q2 0 2 2v4m0 6v4q0 2-2 2h-4m-6 0H5q-2 0-2-2v-4'
)
export const Sun = icon(
  'Sun',
  'M17 12a5 5 0 1 1-10 0 5 5 0 1 1 10 0ZM12 2v2m0 16v2M2 12h2m16 0h2M5 5l1 1m12 12 1 1m0-14-1 1M6 18l-1 1'
)
export const Moon = icon('Moon', 'M20 15A9 9 0 1 1 9 3q-2 6 2 10t9 2Z')

// 文件与开发工具
export const Archive = icon(
  'Archive',
  'M2 4h20v5H2zM4 9v10q0 2 2 2h12q2 0 2-2V9M10 13h4'
)
export const ClipboardList = icon(
  'ClipboardList',
  'M8 5H5Q3 5 3 7v13q0 2 2 2h14q2 0 2-2V7q0-2-2-2h-3M8 3h8v4H8zM8 12h.1m4 0h4M8 17h.1m4 0h4'
)
export const Code2 = icon('Code2', 'M7 6l-5 6 5 6m10-12 5 6-5 6M14 3l-4 18')
export const File = icon(
  'File',
  'M6 2h8l6 6v12q0 2-2 2H6q-2 0-2-2V4q0-2 2-2ZM14 2v6h6'
)
export const FileArchive = icon(
  'FileArchive',
  'M6 2h8l6 6v12q0 2-2 2H6q-2 0-2-2V4q0-2 2-2ZM14 2v6h6M9 3h1m0 3h1M9 9h1m0 3h1m-3 3h4v3H8z'
)
export const FileImage = icon(
  'FileImage',
  'M6 2h8l6 6v12q0 2-2 2H6q-2 0-2-2V4q0-2 2-2ZM14 2v6h6M4 18l5-5 3 3 3-2 5 5M9 8h.3'
)
export const FilePenLine = icon(
  'FilePenLine',
  'M8 22H6q-2 0-2-2V4q0-2 2-2h8l6 6v1M14 2v6h6M12 19l7-7 3 3-7 7h-3zM8 12h4'
)
export const FilePlus = icon(
  'FilePlus',
  'M6 2h8l6 6v12q0 2-2 2H6q-2 0-2-2V4q0-2 2-2ZM14 2v6h6M9 15h6m-3-3v6'
)
export const FileText = icon(
  'FileText',
  'M6 2h8l6 6v12q0 2-2 2H6q-2 0-2-2V4q0-2 2-2ZM14 2v6h6M8 8h2m-2 5h8m-8 4h6'
)
export const Folder = icon(
  'Folder',
  'M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2z'
)
export const FolderOpen = icon(
  'FolderOpen',
  'M2 18V6q0-2 2-2h5l3 3h7q2 0 2 1M2 18l3-7h17l-3 8q-.5 1-2 1H4q-2 0-2-2Z'
)
export const FolderPlus = icon(
  'FolderPlus',
  'M2 6q0-2 2-2h5l3 3h8q2 0 2 2v9q0 2-2 2H4q-2 0-2-2zM9 13h6m-3-3v6'
)
export const FolderGit2 = icon(
  'FolderGit2',
  'M10 20H4q-2 0-2-2V6q0-2 2-2h5l3 3h8q2 0 2 2v2M14 11v7M14 17q7 0 7-3M16 20a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z'
)
export const FolderTree = icon(
  'FolderTree',
  'M2 4h4l2 2h4v5H2zM13 14h3l2 2h4v5h-9zM5 14v4h5'
)
export const ListTree = icon('ListTree', 'M3 4h6M6 8v11h5M6 12h5m4 0h6m-6 7h6')
export const ListChecks = icon(
  'ListChecks',
  'M2 6l2 2 4-5M11 6h10M2 16l2 2 4-5m3 3h10'
)
export const GitBranch = icon(
  'GitBranch',
  'M6 3v13m0 0q0-5 6-5t6-3M9 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'
)
export const GitCommitHorizontal = icon(
  'GitCommitHorizontal',
  'M2 12h6m8 0h6M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0Z'
)
export const Save = icon(
  'Save',
  'M3 5q0-2 2-2h11l5 5v11q0 2-2 2H5q-2 0-2-2ZM8 3v6h7V3M7 21v-7h10v7'
)
export const Upload = icon('Upload', 'M12 15V3m-5 5 5-5 5 5M3 15v5h18v-5')
export const Paperclip = icon(
  'Paperclip',
  'M8 13l7-7q2-2 4 0t0 4l-9 9q-3 3-6 0t0-6L14 3M8 13q-2 2 0 3l8-8'
)
export const Terminal = icon('Terminal', 'M4 5l7 7-7 7M13 19h8')
export const FlaskConical = icon(
  'FlaskConical',
  'M9 3h6M10 3v6L3 19q-1 2 2 2h14q3 0 2-2L14 9V3M7 14h10'
)
export const Wrench = icon(
  'Wrench',
  'M14 3a6 6 0 0 0-5 8l-6 6q-2 2 0 4t4 0l6-6a6 6 0 0 0 8-6l-4 3-4-4 3-5Z'
)

// 设备与网络
export const Database = icon(
  'Database',
  'M3 6a9 3.5 0 1 0 18 0 9 3.5 0 1 0-18 0ZM3 6v12a9 3.5 0 0 0 18 0V6M3 12a9 3.5 0 0 0 18 0'
)
export const Server = icon(
  'Server',
  'M3 3h18v7H3zM3 14h18v7H3zM7 6.5h.4M7 17.5h.4'
)
export const HardDrive = icon(
  'HardDrive',
  'M2 14l4-10h12l4 10v6H2zM2 14h20M6 17h.2m4 0h.2'
)
export const Monitor = icon(
  'Monitor',
  'M4 3h16q2 0 2 2v10q0 2-2 2H4q-2 0-2-2V5q0-2 2-2ZM12 17v4m-5 0h10'
)
export const Smartphone = icon(
  'Smartphone',
  'M7 2h10q2 0 2 2v16q0 2-2 2H7q-2 0-2-2V4q0-2 2-2ZM10 5h4m-3 14h2'
)
export const Globe = icon(
  'Globe',
  'M22 12a10 10 0 1 1-20 0 10 10 0 1 1 20 0ZM2 12h20M12 2q-8 10 0 20 8-10 0-20Z'
)
export const Network = icon(
  'Network',
  'M9 2h6v6H9zM2 16h6v6H2zM16 16h6v6h-6zM12 8v4M5 16v-4h14v4'
)
export const Wifi = icon(
  'Wifi',
  'M2 8q10-9 20 0M5 12q7-6 14 0M8 16q4-4 8 0m-4 4h.1'
)
export const Radio = icon(
  'Radio',
  'M5 5q-6 7 0 14M19 5q6 7 0 14M8 8q-3 4 0 8m8-8q3 4 0 8M14 12a2 2 0 1 1-4 0 2 2 0 1 1 4 0Z'
)
export const Plug = icon(
  'Plug',
  'M8 3v5m8-5v5M4 8h16M6 8v4a6 6 0 0 0 12 0V8M12 18v4'
)
export const Cable = icon(
  'Cable',
  'M3 3h7v6H3zM5 9v3h3V9M6.5 12v5q0 4 4 4H14M14 15h7v6h-7ZM16 15v-3h3v3M17.5 12V7q0-4-4-4'
)
export const Link = icon(
  'Link',
  'M10 14l4-4M8 11l-4 4q-3 3 0 6t6-1l3-3m-2-10 3-3q3-3 6 0t0 6l-3 3'
)
export const Route = icon(
  'Route',
  'M8 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM22 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 5h9q4 0 4 3.5T17 12H7q-4 0-4 3.5T7 19h9'
)
export const Waypoints = icon(
  'Waypoints',
  'M14 5a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM7 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM21 18a2 2 0 1 1-4 0 2 2 0 1 1 4 0ZM12 7v5L6 16m6-4 6 4M3 9l3 1m12 0 3-1'
)
export const Package = icon(
  'Package',
  'M12 2l9 5v10l-9 5-9-5V7zM3 7l9 5 9-5m-9 5v10M8 5l8 5v4'
)
export const PackageOpen = icon(
  'PackageOpen',
  'M3 11v6l9 5 9-5v-6M3 6l9 4 9-4M12 10l-3 4-8-4 2-4 7-4 2 3 2-3 7 4 2 4-8 4-3-4v12'
)
export const Boxes = icon(
  'Boxes',
  'M12 2l5 3v6l-5 3-5-3V5zM7 5l5 3 5-3m-5 3v6M7 11l-5 3v5l5 3 5-3v-5l5-3 5 3v5l-5 3-5-3'
)
export const Settings2 = icon(
  'Settings2',
  'M3 7h4m6 0h8M3 17h8m6 0h4M13 7a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM17 17a3 3 0 1 1-6 0 3 3 0 1 1 6 0Z'
)
export const SlidersHorizontal = icon(
  'SlidersHorizontal',
  'M3 5h18M3 12h18M3 19h18M8 3v4m8 3v4m-6 3v4'
)

// 用户、消息与权限
export const AtSign = icon(
  'AtSign',
  'M16 12a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM16 8v6q0 4 4 2c4-6-1-14-8-14A10 10 0 1 0 17 21'
)
export const ContactRound = icon(
  'ContactRound',
  'M5 3h14q2 0 2 2v14q0 2-2 2H5q-2 0-2-2V5q0-2 2-2ZM15 10a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM6 20q1-5 6-5t6 5'
)
export const Gamepad2 = icon(
  'Gamepad2',
  'M7 6h10q3 0 4 6l1 6q-1 4-6-2H8q-5 6-6 2l1-6q1-6 4-6ZM6 11h4m-2-2v4m7-1h.1m2.5-2h.1'
)
export const Headphones = icon(
  'Headphones',
  'M3 13v-2a9 9 0 0 1 18 0v6q0 4-4 4h-1v-9h5M3 12h5v9H7q-4 0-4-4z'
)
export const Heart = icon(
  'Heart',
  'M12 21C8 17 2 14 2 9a5.5 5.5 0 0 1 10-3 5.5 5.5 0 0 1 10 3c0 5-6 8-10 12Z'
)
export const MessageCircle = icon(
  'MessageCircle',
  'M4 17A10 9 0 1 1 9 20l-6 2z'
)
export const MessageSquare = icon(
  'MessageSquare',
  'M6 3h12q3 0 3 3v9q0 3-3 3H9l-6 4V6q0-3 3-3Z'
)
export const Share2 = icon(
  'Share2',
  'M8 12a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM21 5a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM21 19a3 3 0 1 1-6 0 3 3 0 1 1 6 0ZM8 11l7-5M8 13l7 5'
)
export const Shield = icon(
  'Shield',
  'M12 2Q8 5 4 5v7q0 6 8 10 8-4 8-10V5q-4 0-8-3Z'
)
export const ShieldCheck = icon(
  'ShieldCheck',
  'M12 2Q8 5 4 5v7q0 6 8 10 8-4 8-10V5q-4 0-8-3ZM8 12l3 3 5-6'
)
export const ThumbsUp = icon(
  'ThumbsUp',
  'M3 10h4v11H3zM7 10l4-4 1-4q4 0 3 5l-1 3h5q3 0 2 3l-2 7q0 1-3 1H7'
)
export const UserPlus = icon(
  'UserPlus',
  'M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21q0-6 7-6t7 6M16 10h6m-3-3v6'
)
export const UsersRound = icon(
  'UsersRound',
  'M13 7a4 4 0 1 1-8 0 4 4 0 1 1 8 0ZM2 21q0-6 7-6t7 6M16 3q6 4 0 8m2 4q4 1 4 6'
)

export { CircleAlert as AlertCircle, LoaderCircle as Loader2, Globe as Globe2 }
